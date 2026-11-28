import type { Metadata } from "next";
import { SignupForm } from "@/components/auth/auth-forms";
import { AuthNotConfigured } from "@/components/auth/not-configured";
import { AuthHeading } from "@/components/auth/auth-card";
import { isSupabaseConfigured } from "@/lib/config";

export const metadata: Metadata = { title: "Create account" };

export default function SignupPage() {
  if (!isSupabaseConfigured) {
    return (
      <>
        <AuthHeading title="Create your workspace" />
        <AuthNotConfigured />
      </>
    );
  }
  return <SignupForm />;
}
