import type { Metadata } from "next";
import { WritingView } from "@/components/writing/writing-view";

export const metadata: Metadata = { title: "Writing" };

export default function Page() {
  return <WritingView />;
}
