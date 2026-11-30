import type { Metadata } from "next";
import { Suspense } from "react";
import { ReviewSession } from "@/components/flashcards/review-session";

export const metadata: Metadata = { title: "Review" };

export default function Page() {
  return (
    <Suspense>
      <ReviewSession />
    </Suspense>
  );
}
