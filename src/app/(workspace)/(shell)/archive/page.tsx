import type { Metadata } from "next";
import { ArchiveView } from "@/components/semesters/archive-view";

export const metadata: Metadata = { title: "Archive" };

export default function ArchivePage() {
  return <ArchiveView />;
}
