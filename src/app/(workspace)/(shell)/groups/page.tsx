import type { Metadata } from "next";
import { GroupsView } from "@/components/groups/groups-view";

export const metadata: Metadata = { title: "Study groups" };

export default function Page() {
  return <GroupsView />;
}
