import { describe, expect, it } from "vitest";
import { checklistProgress, formatMoney, fromCanvas, fromMoodle, localDue, monthSummaries, readingEaseLabel, textStats, urgentOpportunities, wordsPerDay } from "./ecosystem";

describe("writing", () => {
  it("counts words, sentences and long sentences, ignoring citations and math", () => {
    const s = textStats("The cat sat on the mat [@smith2020]. It was happy! $E = mc^2$ is famous.\n\nNew paragraph here.");
    expect(s).toMatchObject({ words: 15, sentences: 4, paragraphs: 2, longSentences: 0, readingMinutes: 1 });
    expect(s.readingEase).toBeNull();
    const long = textStats(Array.from({ length: 40 }, () => "word").join(" ") + ".");
    expect(long.longSentences).toBe(1);
  });
  it("estimates reading ease for longer text", () => {
    const easy = textStats("The dog ran. The cat sat. ".repeat(10));
    const hard = textStats("Institutional epistemological considerations necessitate comprehensive methodological justification. ".repeat(6));
    expect(easy.readingEase!).toBeGreaterThan(hard.readingEase!);
    expect(readingEaseLabel(hard.readingEase)).toMatch(/difficult/i);
  });
  it("computes words per day to the target", () => {
    expect(wordsPerDay(500, 2000, "2026-12-01", "2026-12-05")).toBe(300);
    expect(wordsPerDay(2500, 2000, "2026-12-01", "2026-12-05")).toBeNull();
    expect(wordsPerDay(0, 2000, "2026-12-06", "2026-12-05")).toBeNull();
  });
});

describe("finance", () => {
  const ex = [
    { kind: "expense" as const, amount: 80.1, currency: "BAM", category: "Food", occurred_on: "2026-12-02" },
    { kind: "expense" as const, amount: 20.2, currency: "BAM", category: "Food", occurred_on: "2026-12-05" },
    { kind: "income" as const, amount: 300, currency: "BAM", category: "Scholarship", occurred_on: "2026-12-01" },
    { kind: "expense" as const, amount: 15, currency: "EUR", category: "Books & supplies", occurred_on: "2026-12-03" },
    { kind: "expense" as const, amount: 999, currency: "BAM", category: "Rent", occurred_on: "2026-11-30" },
  ];
  it("summarises a month per currency with budget status, without mixing currencies", () => {
    const s = monthSummaries(ex, [{ category: "Food", monthly_limit: 110, currency: "BAM" }, { category: "Transport", monthly_limit: 50, currency: "BAM" }], "2026-12");
    expect(s.map((x) => x.currency)).toEqual(["BAM", "EUR"]);
    expect(s[0]).toMatchObject({ income: 300, spent: 100.3, net: 199.7 });
    expect(s[0]!.byCategory).toEqual([
      { category: "Food", spent: 100.3, limit: 110, status: "near" },
      { category: "Transport", spent: 0, limit: 50, status: "ok" },
    ]);
    expect(s[1]).toMatchObject({ spent: 15, byCategory: [{ category: "Books & supplies", status: "no_budget" }] });
  });
  it("formats money with the currency code", () => {
    expect(formatMoney(12.5, "BAM")).toBe("BAM 12.50");
  });
});

describe("opportunities", () => {
  it("tracks checklists and urgent deadlines", () => {
    expect(checklistProgress({ requirements: [{ id: "1", text: "CV", done: true }, { id: "2", text: "Letter", done: false }] })).toEqual({ done: 1, total: 2 });
    const list = [
      { id: "a", deadline: "2026-12-10", status: "saved" as const },
      { id: "b", deadline: "2026-12-05", status: "preparing" as const },
      { id: "c", deadline: "2026-12-04", status: "applied" as const },
      { id: "d", deadline: "2027-02-01", status: "saved" as const },
    ];
    expect(urgentOpportunities(list, "2026-12-01").map((o) => o.id)).toEqual(["b", "a"]);
  });
});

describe("LMS import", () => {
  it("normalises Canvas and Moodle assignments", () => {
    expect(fromCanvas({ id: 7, name: "Physics" }, [{ id: 1, name: "Lab 1", due_at: "2026-12-10T22:59:00Z", points_possible: 10, html_url: "https://canvas.example/a/1" }])).toEqual([
      { externalId: "canvas:1", courseExternalId: "canvas:7", courseName: "Physics", title: "Lab 1", dueAt: "2026-12-10T22:59:00Z", points: 10, url: "https://canvas.example/a/1" },
    ]);
    const m = fromMoodle([{ id: 3, fullname: "Calculus", assignments: [{ id: 9, name: "HW", duedate: 0, grade: 0 }] }], "https://moodle.example/");
    expect(m[0]).toMatchObject({ externalId: "moodle:9", dueAt: null, points: null, url: "https://moodle.example/mod/assign/view.php?id=9" });
  });
  it("converts due instants to the student's local date and time", () => {
    expect(localDue("2026-12-10T22:59:00Z", "Europe/Sarajevo")).toEqual({ date: "2026-12-10", time: "23:59" });
    expect(localDue("2026-12-10T23:30:00Z", "Europe/Sarajevo")).toEqual({ date: "2026-12-11", time: "00:30" });
    expect(localDue(null, "UTC")).toEqual({ date: null, time: null });
  });
});
