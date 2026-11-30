import { describe, expect, it } from "vitest";
import { briefingLines } from "./briefing";

describe("briefing", () => {
  it("summarises the day from facts", () => {
    expect(
      briefingLines({
        date: "2026-12-07",
        classes: [{ time: "09:00", course: "Physics", kind: "lecture", location: null }],
        deadlines: [{ title: "Essay", when: "tomorrow", course: null }],
        overdue: 1,
        exams: [{ name: "Midterm", course: "Physics", days: 2, readiness: "on track" }],
        dueCards: 5,
        plannedBlocks: [{ time: "16:00", title: "Prepare: Midterm" }],
        focusMinutesYesterday: 75,
      }),
    ).toEqual([
      "1 class today, first at 09:00 (Physics).",
      "Next exam: Midterm (Physics) in 2 days — readiness: on track.",
      "Due soon: Essay (tomorrow).",
      "1 overdue task — reschedule or finish it first.",
      "Planned study: 16:00 Prepare: Midterm.",
      "5 flashcards due for review.",
      "Yesterday you focused for 75 minutes.",
    ]);
  });
  it("handles an empty day", () => {
    expect(briefingLines({ date: "x", classes: [], deadlines: [], overdue: 0, exams: [], dueCards: 0, plannedBlocks: [], focusMinutesYesterday: 0 })).toEqual(["No classes today."]);
  });
});
