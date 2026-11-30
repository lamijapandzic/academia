import type { Metadata } from "next";
import { LecturesView } from "@/components/lectures/lectures";

export const metadata: Metadata = { title: "Lecture Companion" };

export default function Page() {
  return <LecturesView />;
}
