import type { Metadata } from "next";
import { Suspense } from "react";
import { ExamCenter } from "@/components/exams/exam-center";

export const metadata: Metadata = { title: "Exam Center" };

export default function Page() {
  return (
    <Suspense>
      <ExamCenter />
    </Suspense>
  );
}
