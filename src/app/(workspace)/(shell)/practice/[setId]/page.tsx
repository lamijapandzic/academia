import type { Metadata } from "next";
import { Suspense } from "react";
import { SetPage } from "@/components/practice/set-page";

export const metadata: Metadata = { title: "Practice set" };

export default function Page() {
  return (
    <Suspense>
      <SetPage />
    </Suspense>
  );
}
