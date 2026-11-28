import type { Metadata } from "next";
import { Suspense } from "react";
import { VerifyEmailNotice } from "@/components/auth/auth-forms";

export const metadata: Metadata = { title: "Confirm your email" };

export default function VerifyEmailPage() {
  return (
    <Suspense>
      <VerifyEmailNotice />
    </Suspense>
  );
}
