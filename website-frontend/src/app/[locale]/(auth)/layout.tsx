import AuthChrome from "@/features/auth/AuthChrome";

// Nhom trang dang nhap/dang ky/khoi phuc: khung toi gian, khong header day du.
export default function AuthLayout({ children }: { children: React.ReactNode }) {
  return <AuthChrome>{children}</AuthChrome>;
}
