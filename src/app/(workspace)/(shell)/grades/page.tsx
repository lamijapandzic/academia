import type { Metadata } from "next";
import { GradesOverview } from "@/components/grades/grades-overview";

export const metadata: Metadata = { title: "Grades" };

export default function GradesPage() {
  return <GradesOverview />;
}
