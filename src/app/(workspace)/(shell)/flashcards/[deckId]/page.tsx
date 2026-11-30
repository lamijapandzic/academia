import type { Metadata } from "next";
import { Suspense } from "react";
import { DeckPage } from "@/components/flashcards/deck-page";

export const metadata: Metadata = { title: "Deck" };

export default function Page() {
  return (
    <Suspense>
      <DeckPage />
    </Suspense>
  );
}
