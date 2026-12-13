import type { Metadata } from "next";
import { TrackerView } from "@/components/tracker-view";

export const metadata: Metadata = { title: "Ibadet" };

export default function Page() {
  return <TrackerView />;
}
