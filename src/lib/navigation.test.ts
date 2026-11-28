import { describe, expect, it } from "vitest";
import { arrangeNavigation, NAV_SECTIONS } from "./navigation";

describe("arrangeNavigation", () => {
  it("returns the catalogue unchanged by default", () => {
    expect(arrangeNavigation(null).map((s) => s.items.length)).toEqual(NAV_SECTIONS.map((s) => s.items.length));
  });

  it("hides items but never locked ones", () => {
    const sections = arrangeNavigation({ order: {}, hidden: ["calendar", "overview", "settings"], pinned: [] });
    const ids = sections.flatMap((s) => s.items.map((i) => i.id));
    expect(ids).not.toContain("calendar");
    expect(ids).toContain("overview");
    expect(ids).toContain("settings");
  });

  it("applies a custom order and appends unknown items", () => {
    const sections = arrangeNavigation({ order: { workspace: ["grades", "courses"] }, hidden: [], pinned: [] });
    expect(sections[0]!.items.map((i) => i.id)).toEqual(["grades", "courses", "overview", "calendar", "tasks"]);
  });
});
