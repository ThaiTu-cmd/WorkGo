import SiteChrome from "@/components/layout/SiteChrome";

// Nhom trang da trung tu (Dot 2+): moi trang co route rieng, dung chung header/footer/modal dang nhap.
export default function ShopLayout({ children }: { children: React.ReactNode }) {
  return <SiteChrome>{children}</SiteChrome>;
}
