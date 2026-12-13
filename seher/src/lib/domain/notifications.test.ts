import { registry } from "@/content/registry";
import { reviewKey } from "@/content/review";
import { describe, expect, it } from "vitest";
import { TEMPLATES } from "@/content/notification-templates";
import {
  defaultNotificationPrefs,
  NOTIFICATION_CATEGORIES,
  notificationPrefsSchema,
  type NotificationCategory,
  type NotificationPrefs,
} from "./notification-prefs";
import {
  applyQuietHours,
  classifyPushResponse,
  isStale,
  nextRetryAt,
  planNotifications,
  reconcile,
  type StoredJob,
} from "./notifications";
import { wallClock } from "./time";

const DEV = "dev-1";
const base = (patch: Partial<NotificationPrefs> = {}): NotificationPrefs => ({ ...defaultNotificationPrefs("bs", "sarajevo"), ...patch });
const only = (cats: NotificationCategory[]) =>
  Object.fromEntries(NOTIFICATION_CATEGORIES.map((k) => [k, cats.includes(k)])) as NotificationPrefs["categories"];
const local = (d: Date, tz = "Europe/Sarajevo") => {
  const w = wallClock(d, tz);
  return `${w.date} ${String(Math.floor(w.minutes / 60)).padStart(2, "0")}:${String(w.minutes % 60).padStart(2, "0")}`;
};

describe("preferences schema", () => {
  it("accepts defaults and rejects bad input", () => {
    expect(notificationPrefsSchema.safeParse(base()).success).toBe(true);
    expect(notificationPrefsSchema.safeParse({ ...base(), cityId: "vienna" }).success).toBe(false);
    expect(notificationPrefsSchema.safeParse({ ...base(), eventOffsets: [5] }).success).toBe(false);
    expect(notificationPrefsSchema.safeParse({ ...base(), prayerMinutesBefore: 120 }).success).toBe(false);
    expect(notificationPrefsSchema.safeParse({ ...base(), custom: [{ id: "<x>", eventId: "miraj", daysBefore: 2, minutes: 600 }] }).success).toBe(false);
  });
});

describe("event reminders", () => {
  // Raghaib 1449: evening of Thursday 2 Dec 2027 (Umm al-Qura estimate) → "day of" = Fri 3 Dec
  const prefs = base({ categories: only(["event"]), quietHours: null });

  it("sends 7/3/1/0 days before a blessed night at 09:00 local, with the requested Bosnian texts", () => {
    const jobs = planNotifications(DEV, prefs, { now: new Date("2027-11-25T00:00:00Z"), horizonDays: 10 }).filter((j) => j.eventSlug === "raghaib");
    expect(jobs.map((j) => local(j.sendAt))).toEqual(["2027-11-26 09:00", "2027-11-30 09:00", "2027-12-02 09:00", "2027-12-03 09:00"]);
    expect(jobs.map((j) => j.payload.body)).toEqual([
      "Približava se Lejletul-regaib. Upoznaj se s njenim značajem i pripremi se za dane koji dolaze.",
      "Još tri dana do Lejletul-regaiba. Izdvoji vrijeme za dovu i dobrovoljni ibadet.",
      "Večeras nastupa Lejletul-regaib. Pročitaj više o njenom značaju.",
      "Danas je Lejletul-regaib. Posjeti aplikaciju i pročitaj relevantne informacije.",
    ]);
    expect(jobs.every((j) => j.payload.url === "/calendar/raghaib")).toBe(true);
  });

  it("speaks Turkish when the device language is Turkish", () => {
    const jobs = planNotifications(DEV, { ...prefs, lang: "tr", cityId: "istanbul" }, { now: new Date("2027-12-01T00:00:00Z") });
    expect(jobs.find((j) => j.eventSlug === "raghaib")?.payload.body).toBe("Bu gece Regaip Kandili. Önemi hakkında daha fazlasını oku.");
  });

  it("respects chosen offsets, disabled events and custom reminders", () => {
    const now = new Date("2027-11-25T00:00:00Z");
    const a = planNotifications(DEV, { ...prefs, eventOffsets: [1] }, { now, horizonDays: 10 }).filter((j) => j.eventSlug === "raghaib");
    expect(a).toHaveLength(1);
    const b = planNotifications(DEV, { ...prefs, disabledEvents: ["raghaib"] }, { now, horizonDays: 10 }).filter((j) => j.eventSlug === "raghaib");
    expect(b).toHaveLength(0);
    const c = planNotifications(
      DEV,
      { ...prefs, disabledEvents: ["raghaib"], custom: [{ id: "c1", eventId: "raghaib", daysBefore: 2, minutes: 18 * 60 + 30 }] },
      { now, horizonDays: 10 },
    ).filter((j) => j.eventSlug === "raghaib");
    expect(c.map((j) => local(j.sendAt))).toEqual(["2027-12-01 18:30"]);
  });

  it("re-anchors reminders when a reviewer records an official date", () => {
    const now = new Date("2027-11-25T00:00:00Z");
    const overrides = [{ eventId: "raghaib" as const, country: "BA" as const, hijriYear: 1449, date: "2027-12-09", status: "confirmed" as const, authorityRef: "IZ BiH takvim", verifiedBy: "r", verifiedAt: "2027-11-01" }];
    const jobs = planNotifications(DEV, prefs, { now, horizonDays: 20, overrides }).filter((j) => j.eventSlug === "raghaib");
    expect(local(jobs.find((j) => j.payload.body.startsWith("Večeras"))!.sendAt)).toBe("2027-12-09 09:00");
  });

  it("sends nothing religious in production mode until templates are published", () => {
    const jobs = planNotifications(DEV, base({ quietHours: null }), { now: new Date("2027-11-25T00:00:00Z"), horizonDays: 10, mode: "production" });
    expect(jobs.filter((j) => TEMPLATES[j.key.split("|")[3]].status !== "published")).toHaveLength(0);
  });

  it("sends a template in production once a reviewer published exactly that text", () => {
    const opts = { now: new Date("2027-11-25T00:00:00Z"), horizonDays: 10, mode: "production" as const };
    const prefs = base({ quietHours: null, categories: only(["event"]) });
    const key = reviewKey("template", "night.7");
    const sum = registry().find((r) => r.key === key)!.checksum;
    const ok = planNotifications(DEV, prefs, { ...opts, published: { [key]: sum } });
    expect(ok.map((j) => j.key.split("|")[3])).toEqual(["night.7"]);
    expect(planNotifications(DEV, prefs, { ...opts, published: { [key]: "f".repeat(64) } })).toHaveLength(0);
  });
});

describe("prayer, sehur and iftar", () => {
  it("plans prayer reminders N minutes before, in the city's zone, across DST", () => {
    const prefs = base({ categories: only(["prayer"]), prayers: ["dhuhr"], prayerMinutesBefore: 10 });
    const jobs = planNotifications(DEV, prefs, { now: new Date("2026-03-27T12:00:00Z"), horizonDays: 3 });
    // dhuhr ≈ 11:59 CET on 28 Mar, ≈ 12:59 CEST on 29 Mar
    const times = jobs.map((j) => local(j.sendAt));
    expect(times[0].startsWith("2026-03-28 11:4")).toBe(true);
    expect(times[1].startsWith("2026-03-29 12:4")).toBe(true);
    expect(jobs[0].payload.body).toMatch(/^Podne nastupa za 10 minuta, u 1\d:\d\d \(izračunato vrijeme\)\.$/);
  });

  it("ignores quiet hours for prayer and sehur but shifts other categories", () => {
    const prefs = base({ categories: only(["prayer", "sehur", "friday"]), prayers: ["fajr"], prayerMinutesBefore: 0, quietHours: { start: 22 * 60, end: 10 * 60 } });
    // 1 Ramadan 1448 ≈ 8 Feb 2027; 12 Feb 2027 is a Friday
    const jobs = planNotifications(DEV, prefs, { now: new Date("2027-02-10T12:00:00Z"), horizonDays: 3 });
    const fajr = jobs.filter((j) => j.category === "prayer");
    const sehur = jobs.filter((j) => j.category === "sehur");
    expect(fajr.length).toBeGreaterThan(0);
    expect(sehur.length).toBeGreaterThan(0);
    expect(wallClock(fajr[0].sendAt, "Europe/Sarajevo").minutes).toBeLessThan(6 * 60);
    const friday = jobs.find((j) => j.category === "friday")!;
    expect(local(friday.sendAt)).toBe("2027-02-12 10:00"); // moved from 09:00 to the end of quiet hours
  });

  it("plans sehur and iftar only during Ramadan", () => {
    const prefs = base({ categories: only(["sehur", "iftar"]) });
    expect(planNotifications(DEV, prefs, { now: new Date("2026-12-13T00:00:00Z") })).toHaveLength(0);
    const r = planNotifications(DEV, prefs, { now: new Date("2027-02-15T00:00:00Z") });
    expect(r.filter((j) => j.category === "iftar").length).toBeGreaterThan(0);
  });
});

describe("other categories", () => {
  it("white days the evening before the 13th, not in Dhul-Hijjah", () => {
    const prefs = base({ categories: only(["white_days"]), quietHours: null });
    const jobs = planNotifications(DEV, prefs, { now: new Date("2026-12-13T00:00:00Z"), horizonDays: 40 });
    expect(jobs.length).toBeGreaterThanOrEqual(1);
    expect(jobs[0].payload.body).toContain("redžeb");
  });

  it("Monday/Thursday reminders skip Ramadan and forbidden days", () => {
    const prefs = base({ categories: only(["mon_thu"]), quietHours: null });
    const ramadan = planNotifications(DEV, prefs, { now: new Date("2027-02-15T00:00:00Z"), horizonDays: 7 });
    expect(ramadan).toHaveLength(0);
    const normal = planNotifications(DEV, prefs, { now: new Date("2026-12-13T00:00:00Z"), horizonDays: 7 });
    expect(normal.map((j) => j.payload.body)).toContain("Sutra je ponedjeljak. Sunnet je dobrovoljno postiti ponedjeljkom i četvrtkom.");
  });

  it("daily hadith uses the same hadith for everyone that day", () => {
    const prefs = base({ categories: only(["daily_hadith"]), quietHours: null });
    const a = planNotifications("a", prefs, { now: new Date("2026-12-13T00:00:00Z") });
    const b = planNotifications("b", prefs, { now: new Date("2026-12-13T00:00:00Z") });
    expect(a[0].payload.body).toBe(b[0].payload.body);
  });

  it("produces unique keys and is deterministic", () => {
    const prefs = base({ categories: Object.fromEntries(Object.keys(base().categories).map((k) => [k, true])) as NotificationPrefs["categories"] });
    const now = new Date("2027-02-14T00:00:00Z");
    const a = planNotifications(DEV, prefs, { now, horizonDays: 10 });
    const keys = a.map((j) => j.key);
    expect(new Set(keys).size).toBe(keys.length);
    expect(planNotifications(DEV, prefs, { now, horizonDays: 10 })).toEqual(a);
  });
});

describe("quiet hours", () => {
  const q = { start: 22 * 60, end: 7 * 60 };
  it("moves evening times to the next morning and night times to the same morning", () => {
    expect(applyQuietHours("2026-12-13", 23 * 60, q)).toEqual({ date: "2026-12-14", minutes: 420 });
    expect(applyQuietHours("2026-12-13", 3 * 60, q)).toEqual({ date: "2026-12-13", minutes: 420 });
    expect(applyQuietHours("2026-12-13", 9 * 60, q)).toEqual({ date: "2026-12-13", minutes: 540 });
    expect(applyQuietHours("2026-12-13", 13 * 60, { start: 12 * 60, end: 14 * 60 })).toEqual({ date: "2026-12-13", minutes: 840 });
  });
});

describe("reconcile (duplicate prevention + rescheduling)", () => {
  const now = new Date("2026-12-13T00:00:00Z");
  const plan = planNotifications(DEV, base({ categories: only(["prayer"]), prayers: ["dhuhr", "asr"] }), { now });
  const stored = (state: StoredJob["state"], i: number, sendAt = plan[i].sendAt): StoredJob => ({ id: `s${i}`, key: plan[i].key, sendAt, payload: plan[i].payload, state });

  it("inserts only new keys", () => {
    const r = reconcile([stored("pending", 0), stored("sent", 1)], plan, now);
    expect(r.insert.map((j) => j.key)).toEqual(plan.slice(2).map((j) => j.key));
    expect(r.update).toHaveLength(0);
    expect(r.cancel).toHaveLength(0);
  });

  it("never re-sends a sent job and updates a moved pending job", () => {
    const moved = stored("pending", 0, new Date(plan[0].sendAt.getTime() - 3600000));
    const r = reconcile([moved, stored("sent", 1)], plan, now);
    expect(r.update.map((u) => u.id)).toEqual(["s0"]);
    expect(r.insert.find((j) => j.key === plan[1].key)).toBeUndefined();
  });

  it("cancels pending jobs that are no longer planned", () => {
    const orphan: StoredJob = { id: "x", key: `${DEV}|prayer|isha:2026-12-13|prayer.before`, sendAt: new Date("2026-12-13T16:00:00Z"), payload: plan[0].payload, state: "pending" };
    expect(reconcile([orphan], plan, now).cancel).toEqual(["x"]);
  });
});

describe("delivery policy", () => {
  it("classifies push responses", () => {
    expect(classifyPushResponse(201)).toBe("sent");
    expect(classifyPushResponse(410)).toBe("expired");
    expect(classifyPushResponse(404)).toBe("expired");
    expect(classifyPushResponse(429)).toBe("retry");
    expect(classifyPushResponse(503)).toBe("retry");
    expect(classifyPushResponse(null)).toBe("retry");
    expect(classifyPushResponse(400)).toBe("failed");
  });
  it("backs off 1, 5, 30 minutes then gives up", () => {
    const now = new Date("2026-12-13T00:00:00Z");
    expect(nextRetryAt(1, now)?.toISOString()).toBe("2026-12-13T00:01:00.000Z");
    expect(nextRetryAt(3, now)?.toISOString()).toBe("2026-12-13T00:30:00.000Z");
    expect(nextRetryAt(4, now)).toBeNull();
  });
  it("drops stale time-critical notifications", () => {
    const at = new Date("2026-12-13T10:00:00Z");
    expect(isStale("prayer", at, new Date("2026-12-13T10:20:00Z"))).toBe(true);
    expect(isStale("event", at, new Date("2026-12-13T10:20:00Z"))).toBe(false);
  });
});
