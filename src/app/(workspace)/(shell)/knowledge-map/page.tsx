import type { Metadata } from "next";
import { KnowledgeMapView } from "@/components/knowledge/knowledge-map";

export const metadata: Metadata = { title: "Knowledge Map" };

export default function KnowledgeMapPage() {
  return <KnowledgeMapView />;
}
