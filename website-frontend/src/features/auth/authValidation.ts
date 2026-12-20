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
  .pipe(z.string().email("emailInvalid"));

export const passwordSchema = z
  .string()
  .min(8, "passwordMin")
  .refine(value => new TextEncoder().encode(value).length <= 72, "passwordMax");

export const nameSchema = z
  .string()
  .transform((v) => sanitizeText(v))
  .pipe(z.string().min(2, "nameMin"));

export const userNameSchema = z
  .string()
  .transform((v) => stripHtml(v).trim())
  .pipe(
    z
      .string()
      .min(3, "usernameMin")
      .max(50, "usernameMax")
      .regex(/^[A-Za-z0-9._-]+$/, "usernameFormat")
  );

export const loginIdentifierSchema = z
  .string()
  .transform((v) => stripHtml(v).trim())
  .pipe(
    z.string().min(1, "identifierRequired")
  );

export const phoneSchema = z
  .string()
  .transform((v) => stripHtml(v).replace(/\s+/g, ""))
  .pipe(z.string().regex(/^0\d{9}$/, "phoneInvalid"));

export const registerSchema = z
  .object({
    name: nameSchema,
    userName: userNameSchema,
    email: emailSchema,
    phone: phoneSchema,
    password: passwordSchema,
    confirmPassword: z
      .string()
      .min(1, "confirmRequired"),
  })
  .refine((data) => data.password === data.confirmPassword, {
    message: "confirmMismatch",
    path: ["confirmPassword"],
  });

/** Validates that confirmation password is present and matches password. */
export function validateConfirmPassword(password: string, confirmPassword: string): string | undefined {
  const pw = password;
  const cpw = confirmPassword;
  if (!cpw) return "confirmRequired";
  if (pw !== cpw) return "confirmMismatch";
  return undefined;
}

/** Validates password length and confirmation match for registration flows. */
export function validateRegisterPasswords(password: string, confirmPassword: string): string | undefined {
  const pw = password;
  if (pw.length < 8) return "passwordMin";
  if (new TextEncoder().encode(pw).length>72) return "passwordMax";
  return validateConfirmPassword(pw, confirmPassword);
}

// identity-service authenticates by userName or email (POST /auth/token).
export const loginSchema = z.object({
  userName: loginIdentifierSchema,
  password: z.string().min(1,"passwordRequired"),
});

export type RegisterInput = z.input<typeof registerSchema>;
export type LoginInput = z.input<typeof loginSchema>;
