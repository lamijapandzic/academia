import type { Metadata } from "next";
import { Suspense } from "react";
import { AdminApp } from "@/components/admin/admin-app";

export const metadata: Metadata = { title: "Uredništvo", robots: { index: false, follow: false } };

export default function Page() {
  return (
    <Suspense>
      <AdminApp />
    </Suspense>
  );
}
