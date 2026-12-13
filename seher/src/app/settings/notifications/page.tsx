import type { Metadata } from "next";
import { NotificationsView } from "@/components/notifications-view";

export const metadata: Metadata = { title: "Obavještenja" };

export default function Page() {
  return <NotificationsView />;
}
