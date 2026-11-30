"use client";

import { Suspense } from "react";
import { useSearchParams } from "next/navigation";
import { LectureRecorder } from "@/components/lectures/lectures";

function Recorder() {
  const params = useSearchParams();
  return <LectureRecorder defaultCourseId={params.get("course")} />;
}

export default function Page() {
  return (
    <Suspense>
      <Recorder />
    </Suspense>
  );
}
