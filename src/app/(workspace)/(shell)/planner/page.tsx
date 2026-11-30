import type { Metadata } from "next";
import { Suspense } from "react";
import { PlannerView } from "@/components/planner/planner-view";

export const metadata: Metadata = { title: "Study Planner" };

export default function Page() {
  return (
    <Suspense>
      <PlannerView />
    </Suspense>
  );
}
