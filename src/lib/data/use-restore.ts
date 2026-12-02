"use client";

import * as React from "react";
import { useQueryClient } from "@tanstack/react-query";
import type { WorkspaceSnapshot } from "@/lib/domain/types";
import { useRepository } from "./provider";
import type { EntityInput, EntityName, PreferencesPatch, ProfilePatch } from "./repository";
import { orderWithinTable, remapRow, restoreOrder, selfReferences } from "./restore";

type Row = Record<string, unknown>;
const pick = (r: Row, keys: string[]) => Object.fromEntries(keys.filter((k) => k in r).map((k) => [k, r[k]]));
const BATCH = 200;

export interface RestoreResult {
  created: number;
  problems: string[];
}

/** Adds every record of an export to the current workspace (new ids, references preserved). */
export function useRestoreSnapshot() {
  const repo = useRepository();
  const qc = useQueryClient();
  const [progress, setProgress] = React.useState<{ done: number; total: number } | null>(null);

  const run = async (snapshot: WorkspaceSnapshot, total: number): Promise<RestoreResult> => {
    const ids = new Map<string, string>();
    const problems: string[] = [];
    let created = 0;
    const tick = (n: number) => {
      created += n;
      setProgress({ done: created, total });
    };
    setProgress({ done: 0, total });
    const s = snapshot as unknown as Record<string, Row[] | undefined>;
    const step = async (label: string, fn: () => Promise<void>) => {
      try {
        await fn();
      } catch (e) {
        problems.push(`${label.replace(/_/g, " ")}: ${e instanceof Error ? e.message : "failed"}`);
      }
    };

    try {
      await step("academic years", async () => {
        for (const y of s.academic_years ?? []) {
          const n = await repo.createAcademicYear(pick(remapRow(y, ids), ["name", "start_date", "end_date"]) as never);
          ids.set(y.id as string, n.id);
          tick(1);
        }
      });
      await step("semesters", async () => {
        for (const x of s.semesters ?? []) {
          const n = await repo.createSemester(remapRow(x, ids) as never);
          ids.set(x.id as string, n.id);
          if (x.is_archived) await repo.updateSemester(n.id, { is_archived: true });
          tick(1);
        }
      });
      await step("courses", async () => {
        for (const x of s.courses ?? []) {
          if (!ids.has(x.semester_id as string)) continue;
          const n = await repo.createCourse(remapRow(x, ids) as never);
          ids.set(x.id as string, n.id);
          if (x.is_archived) await repo.updateCourse(n.id, { is_archived: true });
          tick(1);
        }
      });
      await step("instructors", async () => {
        for (const x of s.instructors ?? []) {
          if (!ids.has(x.course_id as string)) continue;
          const n = await repo.createInstructor(remapRow(x, ids) as never);
          ids.set(x.id as string, n.id);
          tick(1);
        }
      });
      await step("timetable", async () => {
        for (const x of s.course_schedules ?? []) {
          if (!ids.has(x.course_id as string)) continue;
          const n = await repo.createSchedule(remapRow(x, ids) as never);
          ids.set(x.id as string, n.id);
          tick(1);
        }
      });

      for (const name of restoreOrder()) {
        const rows = s[name];
        if (!rows?.length) continue;
        const self = selfReferences(name);
        await step(name, async () => {
          const ordered = orderWithinTable(rows, self);
          for (let i = 0; i < ordered.length; i += BATCH) {
            const chunk = ordered.slice(i, i + BATCH);
            const inputs = chunk.map((r) => {
              const row = remapRow(r, ids, self);
              if (name === "portfolio_profiles") row.is_public = false; // never publish by restoring
              return row as EntityInput<EntityName>;
            });
            const made = await repo.createMany(name, inputs);
            made.forEach((m, j) => ids.set(chunk[j]!.id as string, (m as { id: string }).id));
            tick(made.length);
          }
          for (const r of ordered) {
            const patch = Object.fromEntries(self.filter((c) => r[c] && ids.has(r[c] as string)).map((c) => [c, ids.get(r[c] as string)]));
            if (Object.keys(patch).length) await repo.update(name, ids.get(r.id as string)!, patch as never);
          }
        });
      }

      if (snapshot.preferences) {
        const p = remapRow(snapshot.preferences as unknown as Row, ids);
        await step("preferences", () => repo.updatePreferences(p as PreferencesPatch).then(() => undefined));
      }
      if (snapshot.profile) {
        const p = remapRow(snapshot.profile as unknown as Row, ids);
        delete p.avatar_path;
        delete p.avatar_url;
        await step("profile", () => repo.updateProfile(p as ProfilePatch).then(() => undefined));
      }
    } finally {
      await qc.invalidateQueries();
      setProgress(null);
    }
    return { created, problems };
  };

  return { run, progress };
}
