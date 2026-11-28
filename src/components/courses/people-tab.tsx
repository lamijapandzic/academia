"use client";

import * as React from "react";
import { useForm, Controller } from "react-hook-form";
import { zodResolver } from "@hookform/resolvers/zod";
import { Mail, MapPin, Pencil, Plus, Clock, Trash2, Users } from "lucide-react";
import { Button } from "@/components/ui/button";
import { Avatar } from "@/components/ui/avatar";
import { Dialog, DialogContent, DialogDescription, DialogFooter, DialogHeader, DialogTitle } from "@/components/ui/dialog";
import { Field } from "@/components/ui/field";
import { Input } from "@/components/ui/input";
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select";
import { EmptyState } from "@/components/ui/empty-state";
import { ConfirmDialog } from "@/components/ui/alert-dialog";
import { qk, useInstructors, useRepoMutation } from "@/lib/data/hooks";
import { instructorInputSchema, type InstructorInput, type InstructorValues } from "@/lib/domain/schemas";
import type { Course, Instructor } from "@/lib/domain/types";
import { INSTRUCTOR_ROLE_LABEL } from "@/lib/format";

export function PeopleTab({ course }: { course: Course }) {
  const instructors = useInstructors();
  const [dialog, setDialog] = React.useState<{ open: boolean; person?: Instructor | null }>({ open: false });
  const [toDelete, setToDelete] = React.useState<Instructor | null>(null);
  const remove = useRepoMutation((repo, id: string) => repo.deleteInstructor(id), { invalidate: [qk.instructors], success: "Removed" });
  const people = (instructors.data ?? []).filter((i) => i.course_id === course.id);

  return (
    <div className="grid max-w-3xl gap-4">
      <div className="flex items-center justify-between">
        <p className="text-[13px] text-muted-foreground">Professors, teaching assistants and their office hours.</p>
        <Button size="sm" variant="secondary" onClick={() => setDialog({ open: true })}>
          <Plus /> Add person
        </Button>
      </div>
      {people.length === 0 ? (
        <EmptyState icon={Users} title="No one added yet" description="Keep contact details and office hours one click away." action={<Button onClick={() => setDialog({ open: true })}>Add your professor</Button>} />
      ) : (
        <ul className="grid gap-3 sm:grid-cols-2">
          {people.map((p) => (
            <li key={p.id} className="group grid gap-3 rounded-lg border border-border bg-surface p-4">
              <div className="flex items-start gap-3">
                <Avatar name={p.name} className="size-9" />
                <div className="min-w-0 flex-1">
                  <p className="truncate text-[14px] font-medium">{p.name}</p>
                  <p className="text-[12px] text-muted-foreground">{INSTRUCTOR_ROLE_LABEL[p.role]}</p>
                </div>
                <div className="flex gap-0.5 opacity-0 transition-opacity group-hover:opacity-100 focus-within:opacity-100 max-md:opacity-100">
                  <Button variant="ghost" size="icon-xs" aria-label={`Edit ${p.name}`} onClick={() => setDialog({ open: true, person: p })}>
                    <Pencil />
                  </Button>
                  <Button variant="ghost" size="icon-xs" aria-label={`Remove ${p.name}`} onClick={() => setToDelete(p)}>
                    <Trash2 />
                  </Button>
                </div>
              </div>
              <dl className="grid gap-1.5 text-[12.5px] text-muted-foreground">
                {p.email ? (
                  <div className="flex items-center gap-2">
                    <Mail className="size-3.5 shrink-0" />
                    <a href={`mailto:${p.email}`} className="truncate text-foreground underline-offset-2 hover:underline">
                      {p.email}
                    </a>
                  </div>
                ) : null}
                {p.office ? (
                  <div className="flex items-center gap-2">
                    <MapPin className="size-3.5 shrink-0" /> {p.office}
                  </div>
                ) : null}
                {p.office_hours ? (
                  <div className="flex items-center gap-2">
                    <Clock className="size-3.5 shrink-0" /> {p.office_hours}
                  </div>
                ) : null}
              </dl>
            </li>
          ))}
        </ul>
      )}
      <PersonDialog open={dialog.open} onOpenChange={(open) => setDialog((d) => ({ ...d, open }))} course={course} person={dialog.person} />
      <ConfirmDialog
        open={Boolean(toDelete)}
        onOpenChange={(o) => !o && setToDelete(null)}
        destructive
        title={`Remove ${toDelete?.name ?? ""}?`}
        description="Their contact details will be removed from this course."
        confirmLabel="Remove"
        onConfirm={async () => {
          if (toDelete) await remove.mutateAsync(toDelete.id);
        }}
      />
    </div>
  );
}

function PersonDialog({ open, onOpenChange, course, person }: { open: boolean; onOpenChange: (o: boolean) => void; course: Course; person?: Instructor | null }) {
  const defaults = React.useMemo<InstructorInput>(
    () =>
      person
        ? { course_id: course.id, name: person.name, role: person.role, email: person.email ?? "", office: person.office ?? "", office_hours: person.office_hours ?? "" }
        : { course_id: course.id, name: "", role: "professor", email: "", office: "", office_hours: "" },
    [course.id, person],
  );
  const form = useForm<InstructorInput, unknown, InstructorValues>({ resolver: zodResolver(instructorInputSchema), defaultValues: defaults });
  React.useEffect(() => {
    if (open) form.reset(defaults);
  }, [open, defaults, form]);
  const save = useRepoMutation((repo, v: InstructorValues) => (person ? repo.updateInstructor(person.id, v) : repo.createInstructor(v)), {
    invalidate: [qk.instructors],
    success: person ? "Saved" : "Added",
  });
  const errors = form.formState.errors;
  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent className="max-w-md">
        <DialogHeader>
          <DialogTitle>{person ? "Edit person" : "Add person"}</DialogTitle>
          <DialogDescription>{course.name}</DialogDescription>
        </DialogHeader>
        <form
          noValidate
          className="grid gap-4"
          onSubmit={form.handleSubmit(async (v) => {
            await save.mutateAsync(v);
            onOpenChange(false);
          })}
        >
          <div className="grid gap-4 sm:grid-cols-[1fr_160px]">
            <Field id="person-name" label="Name" error={errors.name?.message}>
              <Input autoFocus {...form.register("name")} />
            </Field>
            <Field id="person-role" label="Role">
              <Controller
                control={form.control}
                name="role"
                render={({ field }) => (
                  <Select value={field.value} onValueChange={field.onChange}>
                    <SelectTrigger>
                      <SelectValue />
                    </SelectTrigger>
                    <SelectContent>
                      {Object.entries(INSTRUCTOR_ROLE_LABEL).map(([v, l]) => (
                        <SelectItem key={v} value={v}>
                          {l}
                        </SelectItem>
                      ))}
                    </SelectContent>
                  </Select>
                )}
              />
            </Field>
          </div>
          <Field id="person-email" label="Email" optional error={errors.email?.message}>
            <Input type="email" autoComplete="off" {...form.register("email")} />
          </Field>
          <div className="grid gap-4 sm:grid-cols-2">
            <Field id="person-office" label="Office" optional>
              <Input {...form.register("office")} />
            </Field>
            <Field id="person-hours" label="Office hours" optional>
              <Input placeholder="Tue 13:00–14:00" {...form.register("office_hours")} />
            </Field>
          </div>
          <DialogFooter>
            <Button variant="secondary" onClick={() => onOpenChange(false)}>
              Cancel
            </Button>
            <Button type="submit" disabled={save.isPending}>
              {person ? "Save" : "Add"}
            </Button>
          </DialogFooter>
        </form>
      </DialogContent>
    </Dialog>
  );
}
