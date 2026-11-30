"use client";

import { useParams } from "next/navigation";
import { LecturePage } from "@/components/lectures/lectures";

export default function Page() {
  const { lectureId } = useParams<{ lectureId: string }>();
  return <LecturePage id={lectureId} />;
}
