import { z } from "zod";

export function stripHtml(s: unknown): string {
  return String(s ?? "").replace(/<[^>]*>/g, "");
}

export function sanitizeText(s: unknown): string {
  return stripHtml(s).replace(/\s+/g, " ").trim();
}

export const emailSchema = z
  .string()
  .transform((v) => stripHtml(v).trim())
  .pipe(z.string().email("Email chưa đúng định dạng."));

export const passwordSchema = z
  .string()
  .transform((v) => stripHtml(v))
  .pipe(z.string().min(6, "Mật khẩu tối thiểu 6 ký tự."));

export const nameSchema = z
  .string()
  .transform((v) => sanitizeText(v))
  .pipe(z.string().min(2, "Vui lòng nhập tên từ 2 ký tự."));

export const userNameSchema = z
  .string()
  .transform((v) => stripHtml(v).trim())
  .pipe(
    z
      .string()
      .min(3, "Tên đăng nhập tối thiểu 3 ký tự.")
      .regex(/^[A-Za-z0-9._-]+$/, "Tên đăng nhập chỉ gồm chữ, số, dấu . _ -")
  );

export const loginIdentifierSchema = z
  .string()
  .transform((v) => stripHtml(v).trim())
  .pipe(
    z.string().min(3, "Tên đăng nhập hoặc Email tối thiểu 3 ký tự.")
  );

export const phoneSchema = z
  .string()
  .transform((v) => stripHtml(v).replace(/\s+/g, ""))
  .pipe(z.string().regex(/^0\d{9}$/, "Số điện thoại gồm 10 số, bắt đầu bằng 0."));

export const registerSchema = z
  .object({
    name: nameSchema,
    userName: userNameSchema,
    email: emailSchema,
    phone: phoneSchema,
    password: passwordSchema,
    confirmPassword: z
      .string()
      .transform((v) => stripHtml(v))
      .pipe(z.string().min(1, "Vui lòng xác nhận lại mật khẩu.")),
  })
  .refine((data) => data.password === data.confirmPassword, {
    message: "Mật khẩu xác nhận không khớp.",
    path: ["confirmPassword"],
  });

/** Validates that confirmation password is present and matches password. */
export function validateConfirmPassword(password: string, confirmPassword: string): string | undefined {
  const pw = stripHtml(password);
  const cpw = stripHtml(confirmPassword);
  if (!cpw) return "Vui lòng xác nhận lại mật khẩu.";
  if (pw !== cpw) return "Mật khẩu xác nhận không khớp.";
  return undefined;
}

/** Validates password length and confirmation match for registration flows. */
export function validateRegisterPasswords(password: string, confirmPassword: string): string | undefined {
  const pw = stripHtml(password);
  if (pw.length < 6) return "Mật khẩu tối thiểu 6 ký tự.";
  return validateConfirmPassword(pw, confirmPassword);
}

// identity-service authenticates by userName or email (POST /auth/token).
export const loginSchema = z.object({
  userName: loginIdentifierSchema,
  password: passwordSchema,
});

export type RegisterInput = z.input<typeof registerSchema>;
export type LoginInput = z.input<typeof loginSchema>;
