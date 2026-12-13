import type { Metadata } from "next";
import { Suspense } from "react";
import { PrayerView } from "@/components/prayer-view";

export const metadata: Metadata = { title: "Vaktija" };

export default function Page() {
  return (
    <Suspense>
      <PrayerView />
    </Suspense>
  );
}
