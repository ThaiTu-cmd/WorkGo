// URL xem truoc cho file vua chon. Moi File chi tao mot URL (giu trong WeakMap), nen render lai hay StrictMode chay effect 2 lan
// khong lam hong anh. Khong thu hoi tung URL: trinh duyet giai phong khi dong tab.
const urls = new WeakMap<File, string>();

export function previewUrl(file: File): string {
  let url = urls.get(file);
  if (!url) {
    url = URL.createObjectURL(file);
    urls.set(file, url);
  }
  return url;
}
