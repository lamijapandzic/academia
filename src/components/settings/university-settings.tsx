"use client";

import * as React from "react";
import Link from "next/link";
import { toast } from "sonner";
import { Field } from "@/components/ui/field";
import { Input } from "@/components/ui/input";
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select";
import { useUpdateProfile } from "@/lib/data/hooks";
import type { Profile } from "@/lib/domain/types";
import { UNIVERSITIES } from "@/lib/universities/registry";
import { useCurricula } from "@/lib/universities/use-catalog";

/** University, study program, intake year and track. University support is optional. */
export function UniversitySettings({ profile, compact }: { profile: Profile; compact?: boolean }) {
  const update = useUpdateProfile();
  const curricula = useCurricula(profile.university_id);
  const [year, setYear] = React.useState(profile.enrollment_year?.toString() ?? "");
  const saved = () => toast.success("Saved");
  const all = [...(curricula.data?.curricula ?? []).map((c) => ({ ...c, parsed: true })), ...(curricula.data?.unparsed ?? []).map((c) => ({ ...c, parsed: false }))];
  const groups: [string, typeof all][] = [
    ["Current curricula", all.filter((c) => !c.historical && !c.double_degree)],
    ["Double degree / double diploma", all.filter((c) => !c.historical && c.double_degree)],
    ["Earlier curricula (older intakes)", all.filter((c) => c.historical)],
  ];
  const current = all.find((c) => c.id === profile.curriculum_ref);

  return (
    <div className="grid gap-4">
      <div className="grid gap-4 sm:grid-cols-2">
        <Field id="uni" label="University" hint={profile.university_id ? undefined : "Choose IUS to use its grading scale, catalog and academic rules."}>
          <Select
            value={profile.university_id ?? "none"}
            onValueChange={(v) =>
              update.mutate(
                v === "none" ? { university_id: null, program_code: null, curriculum_ref: null } : { university_id: v, grading_system: "gpa_4" },
                { onSuccess: saved },
              )
            }
          >
            <SelectTrigger>
              <SelectValue />
            </SelectTrigger>
            <SelectContent>
              <SelectItem value="none">General (any university)</SelectItem>
              {Object.values(UNIVERSITIES).map((u) => (
                <SelectItem key={u.id} value={u.id}>
                  {u.name}
                </SelectItem>
              ))}
            </SelectContent>
          </Select>
        </Field>
        {profile.university_id ? (
          <Field id="uni-year" label="Year you enrolled" hint="Used to suggest your current curriculum semester.">
            <Input
              type="number"
              min={1990}
              max={2100}
              className="tabular"
              value={year}
              onChange={(e) => setYear(e.target.value)}
              onBlur={() => {
                const v = year === "" ? null : Number(year);
                if (v !== profile.enrollment_year && (v == null || (v >= 1990 && v <= 2100))) update.mutate({ enrollment_year: v }, { onSuccess: saved });
              }}
            />
          </Field>
        ) : null}
      </div>
      {profile.university_id ? (
        <div className="grid gap-4 sm:grid-cols-[1fr_200px]">
          <Field id="uni-program" label="Study program and curriculum">
            <Select
              value={profile.curriculum_ref ?? "none"}
              onValueChange={(v) => {
                const c = all.find((x) => x.id === v);
                update.mutate(
                  { curriculum_ref: v === "none" ? null : v, program_code: c ? c.file.split("_Curriculum")[0]!.slice(0, 64) : null, degree_track: c?.double_degree ? "double_degree" : "standard" },
                  { onSuccess: saved },
                );
              }}
            >
              <SelectTrigger>
                <SelectValue placeholder={curricula.isPending ? "Loading…" : "Choose…"} />
              </SelectTrigger>
              <SelectContent className="max-h-80">
                <SelectItem value="none">Not set</SelectItem>
                {groups.map(([label, list]) =>
                  list.length ? (
                    <React.Fragment key={label}>
                      <div className="px-2 pt-2 pb-1 text-[11px] font-medium text-subtle-foreground">{label}</div>
                      {list.map((c) => (
                        <SelectItem key={c.id} value={c.id}>
                          {c.program_title ?? c.label}
                          {c.partner ? ` · ${c.partner}` : ""}
                          {c.parsed ? "" : " (link only)"}
                        </SelectItem>
                      ))}
                    </React.Fragment>
                  ) : null,
                )}
              </SelectContent>
            </Select>
          </Field>
          <Field id="uni-track" label="Track">
            <Select value={profile.degree_track} onValueChange={(v) => update.mutate({ degree_track: v as Profile["degree_track"] }, { onSuccess: saved })}>
              <SelectTrigger>
                <SelectValue />
              </SelectTrigger>
              <SelectContent>
                <SelectItem value="standard">Standard</SelectItem>
                <SelectItem value="double_degree">Double degree</SelectItem>
              </SelectContent>
            </Select>
          </Field>
        </div>
      ) : null}
      {current && !compact ? (
        <p className="text-[12px] text-muted-foreground">
          {current.label}
          {current.applies_from_intake ? ` · applies to students who started in ${current.applies_from_intake} or later` : ""} ·{" "}
          <a href={current.source_url} target="_blank" rel="noopener noreferrer" className="underline underline-offset-2">
            official PDF
          </a>
          {current.parsed ? null : " · Academia couldn't verify this PDF's layout, so it won't suggest courses from it — add them from the catalog."}
        </p>
      ) : null}
      {profile.university_id && !compact ? (
        <p className="text-[12px] text-muted-foreground">
          <Link href="/courses/catalog" className="font-medium text-foreground underline-offset-2 hover:underline">
            Open the course catalog
          </Link>{" "}
          · <Link href="/progress" className="underline-offset-2 hover:underline">Academic progress</Link>
        </p>
      ) : null}
    </div>
  );
}
