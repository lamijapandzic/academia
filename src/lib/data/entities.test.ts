import { describe, expect, it } from "vitest";
import { readdirSync, readFileSync } from "node:fs";
import path from "node:path";
import { LocalRepository } from "./local-repository";
import { RELATIONS, UNIQUE_KEYS } from "./relations";

class MemoryStorage {
  map = new Map<string, string>();
  getItem(k: string) {
    return this.map.get(k) ?? null;
  }
  setItem(k: string, v: string) {
    this.map.set(k, v);
  }
  removeItem(k: string) {
    this.map.delete(k);
  }
}

async function setup() {
  const repo = new LocalRepository(new MemoryStorage(), { seed: "empty", now: () => new Date("2026-11-28T10:00:00Z") });
  const sem = await repo.createSemester({ name: "W", start_date: "2026-10-01", end_date: "2027-02-01" });
  const course = await repo.createCourse({ semester_id: sem.id, name: "Mechanics" });
  return { repo, sem, course };
}

describe("generic entities (local)", () => {
  it("creates, updates and lists with validation", async () => {
    const { repo, course } = await setup();
    const cat = await repo.create("assessment_categories", { course_id: course.id, name: "Exams", weight: 60 });
    const a = await repo.create("assessments", { course_id: course.id, category_id: cat.id, name: "Midterm", max_points: 50 });
    expect(a.status).toBe("pending");
    const graded = await repo.update("assessments", a.id, { earned_points: 40, status: "graded" });
    expect(graded.earned_points).toBe(40);
    await expect(repo.update("assessments", a.id, { earned_points: null })).rejects.toThrow(/points earned/);
    expect((await repo.list("assessments"))[0]?.name).toBe("Midterm");
  });

  it("rejects references to missing parents and duplicate unique keys", async () => {
    const { repo, course } = await setup();
    await expect(repo.create("assessments", { course_id: course.id, category_id: "nope", name: "X" })).rejects.toThrow(/no longer exists/);
    await repo.create("grading_schemes", { course_id: course.id });
    await expect(repo.create("grading_schemes", { course_id: course.id })).rejects.toThrow(/already exists/);
  });

  it("validates whole batches before writing", async () => {
    const { repo } = await setup();
    await expect(
      repo.createMany("calendar_events", [
        { title: "Ok", start_date: "2026-12-01", end_date: "2026-12-01", all_day: true },
        { title: "Bad", start_date: "2026-12-01", end_date: "2026-12-01", start_time: "10:00", end_time: "09:00" },
      ]),
    ).rejects.toThrow(/end time/);
    expect(await repo.list("calendar_events")).toEqual([]);
  });

  it("cascades and unlinks like the database", async () => {
    const { repo, course, sem } = await setup();
    const cat = await repo.create("assessment_categories", { course_id: course.id, name: "Exams", weight: 100 });
    const a = await repo.create("assessments", { course_id: course.id, category_id: cat.id, name: "Final" });
    const t = await repo.create("tasks", { title: "Revise", course_id: course.id, assessment_id: a.id });
    await repo.create("subtasks", { task_id: t.id, title: "Ch 1" });
    const goal = await repo.create("academic_goals", { type: "target_gpa", title: "GPA", semester_id: sem.id });
    const session = await repo.createSchedule({ course_id: course.id, weekday: 1, start_time: "09:00", end_time: "10:00" });
    await repo.create("attendance_records", { course_id: course.id, schedule_id: session.id, session_date: "2026-10-05", status: "present" });

    await repo.deleteSchedule(session.id);
    expect((await repo.list("attendance_records"))[0]?.schedule_id).toBeNull();

    await repo.remove("assessment_categories", cat.id);
    expect(await repo.list("assessments")).toEqual([]);
    expect((await repo.list("tasks"))[0]?.assessment_id).toBeNull();

    await repo.deleteSemester(sem.id);
    expect(await repo.list("attendance_records")).toEqual([]);
    const [task] = await repo.list("tasks");
    expect(task?.course_id).toBeNull();
    expect(await repo.list("subtasks")).toHaveLength(1);
    expect((await repo.list("academic_goals")).find((g) => g.id === goal.id)?.semester_id).toBeNull();

    await repo.remove("tasks", t.id);
    expect(await repo.list("subtasks")).toEqual([]);
  });

  it("upgrades workspaces saved before Phase 2 tables existed", async () => {
    const storage = new MemoryStorage();
    const old = new LocalRepository(storage, { seed: "empty" });
    await old.createSemester({ name: "W", start_date: "2026-10-01", end_date: "2027-02-01" });
    const key = [...storage.map.keys()][0]!;
    const raw = JSON.parse(storage.map.get(key)!);
    delete raw.tasks;
    storage.setItem(key, JSON.stringify(raw));
    const reopened = new LocalRepository(storage, { seed: "empty" });
    expect(await reopened.list("tasks")).toEqual([]);
    expect(await reopened.listSemesters()).toHaveLength(1);
  });
});

describe("relation map matches the SQL migrations", () => {
  const dir = path.join(import.meta.dirname, "..", "..", "..", "supabase", "migrations");
  const sql = readdirSync(dir)
    .filter((f) => f.endsWith(".sql"))
    .map((f) => readFileSync(path.join(dir, f), "utf8"))
    .join("\n");

  // Collect composite foreign keys per table: "create table public.X ( … foreign key (col, user_id) references public.P (id, user_id) on delete …".
  const fks: { child: string; column: string; parent: string; onDelete: string }[] = [];
  for (const m of sql.matchAll(/create table public\."?(\w+)"? \(([\s\S]*?)\n\);/g)) {
    const [, table, body] = m;
    for (const fk of body!.matchAll(/foreign key \((\w+), user_id\) references public\.(\w+) \(id, user_id\) on delete (cascade|set null)/g)) {
      fks.push({ child: table!, column: fk[1]!, parent: fk[2]!, onDelete: fk[3] === "cascade" ? "cascade" : "set_null" });
    }
    for (const fk of body!.matchAll(/(\w+) uuid references public\.(\w+) \(id\) on delete (cascade|set null)/g)) {
      fks.push({ child: table!, column: fk[1]!, parent: fk[2]!, onDelete: fk[3] === "cascade" ? "cascade" : "set_null" });
    }
  }

  // Foreign keys added later with "alter table … add constraint … foreign key …".
  for (const m of sql.matchAll(/alter table public\.(\w+)[\s\S]*?;/g)) {
    for (const fk of m[0].matchAll(/foreign key \((\w+), user_id\)\s+references public\.(\w+) \(id, user_id\)\s+on delete (cascade|set null)/g)) {
      if (m[1] === "user_preferences") continue; // handled explicitly by the repositories
      fks.push({ child: m[1]!, column: fk[1]!, parent: fk[2]!, onDelete: fk[3] === "cascade" ? "cascade" : "set_null" });
    }
  }

  it("covers every foreign key with the same delete behaviour", () => {
    const key = (r: { child: string; column: string }) => `${r.child}.${r.column}`;
    expect(fks.length).toBeGreaterThan(15);
    expect(RELATIONS.map(key).sort()).toEqual(fks.map(key).sort());
    for (const fk of fks) {
      const rel = RELATIONS.find((r) => r.child === fk.child && r.column === fk.column)!;
      expect({ parent: rel.parent, onDelete: rel.onDelete }, key(fk)).toEqual({ parent: fk.parent, onDelete: fk.onDelete });
    }
  });

  it("declares unique keys that exist in SQL", () => {
    for (const [table, sets] of Object.entries(UNIQUE_KEYS)) {
      for (const cols of sets) expect(sql, `${table}(${cols.join(", ")})`).toMatch(new RegExp(`${table}[\\s\\S]*?${cols.join(", ")}`));
    }
  });
});
