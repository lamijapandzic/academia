import type { Metadata } from "next";
import { ForgotPasswordForm } from "@/components/auth/auth-forms";
import { AuthNotConfigured } from "@/components/auth/not-configured";
import { isSupabaseConfigured } from "@/lib/config";

export const metadata: Metadata = { title: "Reset password" };

export default function ForgotPasswordPage() {
  return isSupabaseConfigured ? <ForgotPasswordForm /> : <AuthNotConfigured />;
}
