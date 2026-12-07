// Client-side image optimization before uploading public catalog media to R2.
// Resizes large JPEG/PNG/WebP images to <= 1920px and re-encodes as WebP (0.82),
// stripping EXIF metadata via canvas draw and falling back safely to the original file.

const OPTIMIZABLE_TYPES = new Set(['image/jpeg', 'image/png', 'image/webp']);
const MIN_BYTES_TO_OPTIMIZE = 250 * 1024;
const MAX_DIMENSION = 1920;
const WEBP_QUALITY = 0.82;

function targetDimensions(width, height, maxDimension) {
  if (!width || !height) return null;
  const longest = Math.max(width, height);
  if (longest <= maxDimension) return { width, height };
  const scale = maxDimension / longest;
  return {
    width: Math.max(1, Math.round(width * scale)),
    height: Math.max(1, Math.round(height * scale)),
  };
}

async function defaultEncode(bitmap, width, height, mime, quality) {
  if (typeof document === 'undefined') return null;
  const canvas = document.createElement('canvas');
  canvas.width = width;
  canvas.height = height;
  const ctx = canvas.getContext('2d');
  if (!ctx) return null;
  ctx.drawImage(bitmap, 0, 0, width, height);
  return new Promise((resolve) => {
    canvas.toBlob((blob) => resolve(blob), mime, quality);
  });
}

function toWebpFileName(name) {
  if (!name || typeof name !== 'string') return 'upload.webp';
  const base = name.replace(/\.[^.]+$/, '');
  return `${base || 'upload'}.webp`;
}

export async function optimizeImageFile(file, options = {}) {
  if (!file || typeof file.size !== 'number' || typeof file.type !== 'string') {
    return file;
  }
  const mime = file.type.toLowerCase();
  const minBytes = options.minBytes ?? MIN_BYTES_TO_OPTIMIZE;
  if (!OPTIMIZABLE_TYPES.has(mime) || file.size <= minBytes) {
    return file;
  }

  const decode = options.decode
    ?? (typeof createImageBitmap === 'function' ? (f) => createImageBitmap(f) : null);
  const encode = options.encode ?? defaultEncode;
  if (!decode || !encode) {
    return file;
  }

  let bitmap = null;
  try {
    bitmap = await decode(file);
    const dims = targetDimensions(bitmap?.width, bitmap?.height, options.maxDimension ?? MAX_DIMENSION);
    if (!dims) return file;

    const blob = await encode(bitmap, dims.width, dims.height, 'image/webp', options.quality ?? WEBP_QUALITY);
    if (!blob || blob.type !== 'image/webp' || blob.size <= 0 || blob.size >= file.size) {
      return file;
    }
    if (typeof File === 'function') {
      return new File([blob], toWebpFileName(file.name), {
        type: 'image/webp',
        lastModified: Date.now(),
      });
    }
    return blob;
  } catch {
    return file;
  } finally {
    if (bitmap && typeof bitmap.close === 'function') {
      try {
        bitmap.close();
      } catch {
        // Ignore close errors on already-released bitmaps.
      }
    }
  }
}
