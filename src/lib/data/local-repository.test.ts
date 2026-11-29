import { beforeEach, describe, expect, it } from "vitest";
import { LocalRepository, LOCAL_STORAGE_KEYS } from "./local-repository";
import { normalizeDashboardLayout, DEFAULT_DASHBOARD_LAYOUT } from "./defaults";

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

const fixedNow = () => new Date("2026-11-28T10:00:00Z");

describe("LocalRepository", () => {
  let storage: MemoryStorage;
  beforeEach(() => {
    storage = new MemoryStorage();
  });

  it("starts empty and persists writes", async () => {
    const repo = new LocalRepository(storage, { seed: "empty", now: fixedNow });
    expect(await repo.listSemesters()).toEqual([]);
    const sem = await repo.createSemester({ name: "Winter", start_date: "2026-10-01", end_date: "2027-02-01" });
    await repo.createCourse({ semester_id: sem.id, name: "Mechanics", credits: 6 });
    const reopened = new LocalRepository(storage, { seed: "empty", now: fixedNow });
    expect((await reopened.listCourses()).map((c) => c.name)).toEqual(["Mechanics"]);
  });

  it("validates input", async () => {
    const repo = new LocalRepository(storage, { seed: "empty", now: fixedNow });
    await expect(repo.createSemester({ name: "", start_date: "2026-10-01", end_date: "2027-02-01" })).rejects.toThrow();
    await expect(repo.createSemester({ name: "Bad", start_date: "2027-10-01", end_date: "2027-02-01" })).rejects.toThrow();
    await expect(repo.createCourse({ semester_id: "missing", name: "X" })).rejects.toThrow(/semester/i);
  });

  it("cascades semester deletion to courses, sessions and preferences", async () => {
    const repo = new LocalRepository(storage, { seed: "empty", now: fixedNow });
    const sem = await repo.createSemester({ name: "Winter", start_date: "2026-10-01", end_date: "2027-02-01" });
    const c = await repo.createCourse({ semester_id: sem.id, name: "Mechanics" });
    await repo.createSchedule({ course_id: c.id, weekday: 1, start_time: "09:00", end_time: "10:00" });
    await repo.createInstructor({ course_id: c.id, name: "Prof" });
    await repo.updatePreferences({ current_semester_id: sem.id, pinned_course_ids: [c.id] });
    await repo.deleteSemester(sem.id);
    expect(await repo.listCourses()).toEqual([]);
    expect(await repo.listSchedules()).toEqual([]);
    expect(await repo.listInstructors()).toEqual([]);
    const prefs = await repo.getPreferences();
    expect(prefs.current_semester_id).toBeNull();
    expect(prefs.pinned_course_ids).toEqual([]);
  });

  it("returns copies so callers cannot mutate stored state", async () => {
    const repo = new LocalRepository(storage, { seed: "empty", now: fixedNow });
    const sem = await repo.createSemester({ name: "Winter", start_date: "2026-10-01", end_date: "2027-02-01" });
    sem.name = "Mutated";
    expect((await repo.listSemesters())[0]?.name).toBe("Winter");
  });

  it("keeps demo data separate from a real local workspace", async () => {
    const local = new LocalRepository(storage, { seed: "empty", now: fixedNow });
    await local.createSemester({ name: "Mine", start_date: "2026-10-01", end_date: "2027-02-01" });
    const demo = new LocalRepository(storage, { seed: "demo", now: fixedNow });
    expect(demo.isDemo).toBe(true);
    expect((await demo.listCourses()).length).toBeGreaterThan(0);
    await demo.deleteAccount();
    expect(storage.getItem(LOCAL_STORAGE_KEYS.demo)).toBeNull();
    const again = new LocalRepository(storage, { seed: "empty", now: fixedNow });
    expect((await again.listSemesters()).map((s) => s.name)).toEqual(["Mine"]);
  });

  it("exports a complete snapshot without internal flags", async () => {
    const repo = new LocalRepository(storage, { seed: "demo", now: fixedNow });
    const snap = await repo.exportSnapshot();
    expect(snap.version).toBe(1);
    expect(snap.courses.length).toBe(5);
    expect("is_demo" in snap).toBe(false);
  });
});

describe("normalizeDashboardLayout", () => {
  it("drops unknown and duplicate widgets and appends new ones", () => {
    const result = normalizeDashboardLayout([
      { id: "courses", visible: false, size: "normal" },
      { id: "courses", visible: true, size: "wide" },
      // @ts-expect-error — simulating a widget removed in a later version
      { id: "retired", visible: true, size: "normal" },
    ]);
    expect(result[0]).toEqual({ id: "courses", visible: false, size: "normal" });
    expect(result).toHaveLength(DEFAULT_DASHBOARD_LAYOUT.length);
  });
});

describe("demo workspace grades", () => {
  it("reproduces the specification's worked example for Classical Mechanics", async () => {
    const { computeCourseGrade, requiredForTarget } = await import("@/lib/domain/grades");
    const repo = new LocalRepository(new MemoryStorage(), { seed: "demo", now: fixedNow });
    const courseId = (await repo.listCourses()).find((c) => c.name === "Classical Mechanics")!.id;
    const cats = (await repo.list("assessment_categories")).filter((c) => c.course_id === courseId);
    const items = (await repo.list("assessments")).filter((a) => a.course_id === courseId);
    const g = computeCourseGrade({ mode: "weighted" }, cats, items);
    expect(g.banked_percent).toBeCloseTo(38.25, 10);
    expect(requiredForTarget(g, 70).required_percent).toBeCloseTo(79.375, 10);
  });
});
