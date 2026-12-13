import type { Metadata } from "next";
import { Suspense } from "react";
import { DuasView } from "@/components/duas-view";
import { Skeleton } from "@/components/ui";

export const metadata: Metadata = { title: "Dove" };

export default function Page() {
  return (
    <Suspense fallback={<Skeleton className="mt-2 h-96 w-full rounded-[var(--radius-card)]" />}>
      <DuasView />
    </Suspense>
  );
}
