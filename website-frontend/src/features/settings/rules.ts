export type Page<T> = { data: T[]; totalPages: number; totalElements: number };
export type FailedUpload = { file: File; error?: unknown };
export const mimeTypes = ["image/jpeg", "image/png", "image/webp", "application/pdf"];

export function addressPage(response: unknown): Page<unknown> {
  const page = ((response as { result?: unknown })?.result ?? response) as Page<unknown>;
  if (!Array.isArray(page?.data)) throw new Error("Invalid address page");
  return page;
}

export function validFiles(files: File[], uploaded = 0) {
  return files.length > 0 && uploaded + files.length <= 5 &&
    files.every(file => file.size > 0 && file.size <= 10 * 1024 * 1024 && mimeTypes.includes(file.type));
}

// A failed upload must never re-submit the application or re-upload the successful files.
export async function uploadFilesWith<T>(
  files: File[],
  generation: string,
  getGeneration: () => string,
  upload: (file: File) => Promise<T>,
): Promise<FailedUpload[]> {
  const failed: FailedUpload[] = [];
  for (const file of files) {
    if (getGeneration() !== generation) throw new Error("Session changed");
    try {
      await upload(file);
    } catch (error) {
      failed.push({ file, error });
    }
  }
  return failed;
}
