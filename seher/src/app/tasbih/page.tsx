import type { Metadata } from "next";
import { Suspense } from "react";
import { TasbihView } from "@/components/tasbih-view";
import { Skeleton } from "@/components/ui";

export const metadata: Metadata = { title: "Tesbih" };

export default function Page() {
  return (
    <Suspense fallback={<Skeleton className="mt-2 h-[28rem] w-full rounded-[var(--radius-card)]" />}>
      <TasbihView />
    </Suspense>
  );
}
