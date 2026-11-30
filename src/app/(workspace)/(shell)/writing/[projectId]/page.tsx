"use client";

import { useParams } from "next/navigation";
import { WritingProjectPage } from "@/components/writing/writing-view";

export default function Page() {
  const { projectId } = useParams<{ projectId: string }>();
  return <WritingProjectPage id={projectId} />;
}
