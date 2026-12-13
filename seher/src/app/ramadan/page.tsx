import type { Metadata } from "next";
import { RamadanView } from "@/components/ramadan-view";

export const metadata: Metadata = { title: "Ramazan" };

export default function Page() {
  return <RamadanView />;
}
