import type { Metadata } from "next";
import { Suspense } from "react";
import { CalendarView } from "@/components/calendar-view";

export const metadata: Metadata = { title: "Kalendar" };

export default function Page() {
  return (
    <Suspense>
      <CalendarView />
    </Suspense>
  );
}
