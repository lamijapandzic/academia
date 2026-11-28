import type { Metadata } from "next";
import { PlannedModule } from "@/components/shell/planned-module";

// Roadmap placeholder — replaced when the module ships. See ROADMAP.md.
export const metadata: Metadata = { title: "Flashcards" };

export default function Page() {
  return <PlannedModule id="flashcards" />;
}
