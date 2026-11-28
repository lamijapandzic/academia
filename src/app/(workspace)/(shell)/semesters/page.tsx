import type { Metadata } from "next";
import { SemestersView } from "@/components/semesters/semesters-view";

export const metadata: Metadata = { title: "Semesters" };

export default function SemestersPage() {
  return <SemestersView />;
}
