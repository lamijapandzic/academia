import type { Metadata } from "next";
import { Suspense } from "react";
import { DocumentViewerPage } from "@/components/library/document-viewer";

export const metadata: Metadata = { title: "Document" };

export default function Page() {
  return (
    <Suspense>
      <DocumentViewerPage />
    </Suspense>
  );
}
