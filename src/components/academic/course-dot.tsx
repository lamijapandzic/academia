import { courseColor } from "@/lib/course-colors";
import type { CourseColor } from "@/lib/domain/types";
import { cn } from "@/lib/utils";

export function CourseDot({ color, className }: { color: CourseColor; className?: string }) {
  return <span aria-hidden className={cn("inline-block size-2 shrink-0 rounded-[3px]", className)} style={{ background: courseColor(color).solid }} />;
}
