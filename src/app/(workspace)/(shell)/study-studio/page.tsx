import type { Metadata } from "next";
import { Suspense } from "react";
import { StudyStudio } from "@/components/ai/study-studio";

export const metadata: Metadata = { title: "Study Studio" };

export default function StudyStudioPage() {
  return (
    <Suspense>
      <StudyStudio />
    </Suspense>
  );
}
