import type { Metadata } from "next";
import { Suspense } from "react";
import { LoginForm } from "@/components/auth/auth-forms";
import { AuthNotConfigured } from "@/components/auth/not-configured";
import { AuthHeading } from "@/components/auth/auth-card";
import { isSupabaseConfigured } from "@/lib/config";

export const metadata: Metadata = { title: "Sign in" };

export default function LoginPage() {
  if (!isSupabaseConfigured) {
    return (
      <>
        <AuthHeading title="Welcome to Academia" />
        <AuthNotConfigured />
      </>
    );
  }
  return (
    <Suspense>
      <LoginForm />
    </Suspense>
  );
}
