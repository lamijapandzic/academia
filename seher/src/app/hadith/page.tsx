import type { Metadata } from "next";
import { HadithView } from "@/components/hadith-view";

export const metadata: Metadata = { title: "Hadis dana" };

export default function Page() {
  return <HadithView />;
}
