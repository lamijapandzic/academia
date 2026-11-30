import type { Metadata } from "next";
import { Suspense } from "react";
import { FocusRoom } from "@/components/focus/focus-room";

export const metadata: Metadata = { title: "Focus Room" };

export default function Page() {
  return (
    <Suspense>
      <FocusRoom />
    </Suspense>
  );
}
