import type { Metadata } from "next";
import { ZikrView } from "@/components/zikr-view";

export const metadata: Metadata = { title: "Zikr poslije namaza" };

export default function Page() {
  return <ZikrView />;
}
