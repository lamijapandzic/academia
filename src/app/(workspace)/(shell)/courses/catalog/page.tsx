import type { Metadata } from "next";
import { CatalogView } from "@/components/catalog/catalog-view";

export const metadata: Metadata = { title: "Course catalog" };

export default function CatalogPage() {
  return <CatalogView />;
}
