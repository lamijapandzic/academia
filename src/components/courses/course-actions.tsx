"use client";

import * as React from "react";
import { Archive, ArchiveRestore, MoreHorizontal, Pencil, Pin, Trash2 } from "lucide-react";
import { Button } from "@/components/ui/button";
import { ConfirmDialog } from "@/components/ui/alert-dialog";
import { DropdownMenu, DropdownMenuContent, DropdownMenuItem, DropdownMenuSeparator, DropdownMenuTrigger } from "@/components/ui/dropdown-menu";
import { CourseDialog } from "@/components/academic/course-dialog";
import { qk, usePreferences, useRepoMutation, useUpdatePreferences } from "@/lib/data/hooks";
import type { Course } from "@/lib/domain/types";

export function useCourseMutations() {
  const archive = useRepoMutation((repo, v: { id: string; archived: boolean }) => repo.updateCourse(v.id, { is_archived: v.archived }), {
    invalidate: [qk.courses],
    success: (c) => (c.is_archived ? `${c.name} archived` : `${c.name} restored`),
  });
  const remove = useRepoMutation((repo, id: string) => repo.deleteCourse(id), {
    invalidate: [qk.courses, qk.schedules, qk.instructors, qk.preferences, ["entity"]],
    success: "Course deleted",
  });
  return { archive, remove };
}

export function CourseActions({ course, align = "end", afterDelete }: { course: Course; align?: "start" | "end"; afterDelete?: () => void }) {
  const [editing, setEditing] = React.useState(false);
  const [confirmDelete, setConfirmDelete] = React.useState(false);
  const { archive, remove } = useCourseMutations();
  const prefs = usePreferences();
  const updatePrefs = useUpdatePreferences();
  const pinned = prefs.data?.pinned_course_ids ?? [];
  const isPinned = pinned.includes(course.id);

  return (
    <>
      <DropdownMenu>
        <DropdownMenuTrigger asChild>
          <Button variant="ghost" size="icon-sm" aria-label={`Actions for ${course.name}`}>
            <MoreHorizontal />
          </Button>
        </DropdownMenuTrigger>
        <DropdownMenuContent align={align} className="w-52">
          <DropdownMenuItem onSelect={() => setEditing(true)}>
            <Pencil /> Edit details
          </DropdownMenuItem>
          {!course.is_archived ? (
            <DropdownMenuItem
              onSelect={() =>
                updatePrefs.mutate({ pinned_course_ids: isPinned ? pinned.filter((p) => p !== course.id) : [...pinned, course.id].slice(-20) })
              }
            >
              <Pin /> {isPinned ? "Unpin from sidebar" : "Pin to sidebar"}
            </DropdownMenuItem>
          ) : null}
          <DropdownMenuItem onSelect={() => archive.mutate({ id: course.id, archived: !course.is_archived })}>
            {course.is_archived ? <ArchiveRestore /> : <Archive />} {course.is_archived ? "Restore" : "Archive"}
          </DropdownMenuItem>
          <DropdownMenuSeparator />
          <DropdownMenuItem destructive onSelect={() => setConfirmDelete(true)}>
            <Trash2 /> Delete…
          </DropdownMenuItem>
        </DropdownMenuContent>
      </DropdownMenu>
      <CourseDialog open={editing} onOpenChange={setEditing} course={course} />
      <ConfirmDialog
        open={confirmDelete}
        onOpenChange={setConfirmDelete}
        destructive
        title={`Delete ${course.name}?`}
        description="This permanently removes the course, its timetable sessions and instructors. Archive it instead if you want to keep its history."
        confirmLabel="Delete course"
        onConfirm={async () => {
          await remove.mutateAsync(course.id);
          afterDelete?.();
        }}
      />
    </>
  );
}
