import { Suspense } from "react";
import { CourseWorkspace } from "@/components/courses/course-workspace";

export default function CoursePage() {
  return (
    <Suspense>
      <CourseWorkspace />
    </Suspense>
  );
}
