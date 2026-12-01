export function listTimeZones(): string[] {
  try {
    const fn = (Intl as unknown as { supportedValuesOf?: (k: string) => string[] }).supportedValuesOf;
    if (fn) return fn("timeZone");
  } catch {
    /* fall through */
  }
  return ["UTC", "Europe/Sarajevo", "Europe/Istanbul", "Europe/London", "Europe/Berlin", "America/New_York", "America/Los_Angeles", "Asia/Tokyo"];
}

export const LANGUAGES = [
  { value: "en", label: "English", available: true },
  { value: "bs", label: "Bosanski (partial)", available: true },
  { value: "tr", label: "Türkçe (partial)", available: true },
] as const;

export const GRADING_SYSTEMS = [
  { value: "percentage", label: "Percentage (0–100%)" },
  { value: "gpa_4", label: "GPA (4.0 scale)" },
  { value: "ects", label: "ECTS grades (A–F)" },
  { value: "letter", label: "Letter grades" },
  { value: "points", label: "Points" },
  { value: "custom", label: "Custom scale" },
] as const;
