import type { Metadata } from "next";
import { Suspense } from "react";
import { AttemptPage } from "@/components/practice/attempt-page";

export const metadata: Metadata = { title: "Attempt" };

export default function Page() {
  return (
    <Suspense>
      <AttemptPage />
    </Suspense>
  );
}
