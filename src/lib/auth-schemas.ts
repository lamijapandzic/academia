import { z } from "zod";

export const emailSchema = z.email("Enter a valid email address").max(254);
export const passwordSchema = z.string().min(8, "Use at least 8 characters").max(72, "Use at most 72 characters");

export const loginSchema = z.object({ email: emailSchema, password: z.string().min(1, "Enter your password") });
export const signupSchema = z.object({
  full_name: z.string().trim().max(120).optional(),
  email: emailSchema,
  password: passwordSchema,
});
export const forgotSchema = z.object({ email: emailSchema });
export const resetSchema = z
  .object({ password: passwordSchema, confirm: z.string() })
  .refine((v) => v.password === v.confirm, { message: "Passwords don't match", path: ["confirm"] });

/** Only allow same-origin relative redirects after authentication. */
export function safeNext(next: string | null | undefined, fallback = "/overview"): string {
  if (!next || !next.startsWith("/") || next.startsWith("//") || next.startsWith("/\\")) return fallback;
  return next;
}
