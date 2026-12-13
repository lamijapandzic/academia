import { z } from "zod";
import { CITIES } from "./cities";
import { EVENTS, type EventId } from "./events";
import { PRAYER_KEYS } from "./prayer-calc";

export const NOTIFICATION_CATEGORIES = [
  "event",
  "prayer",
  "friday",
  "white_days",
  "mon_thu",
  "ramadan_countdown",
  "sehur",
  "iftar",
  "daily_hadith",
  "daily_dua",
  "morning_adhkar",
  "evening_adhkar",
] as const;
export type NotificationCategory = (typeof NOTIFICATION_CATEGORIES)[number];

/** Time-specific alarms the user explicitly asks for: not moved by quiet hours. */
export const QUIET_HOURS_EXEMPT: NotificationCategory[] = ["prayer", "sehur", "iftar"];

export const EVENT_OFFSETS = [7, 3, 1, 0] as const;

const minute = z.number().int().min(0).max(1439);
const eventId = z.enum(EVENTS.map((e) => e.id) as [EventId, ...EventId[]]);

export const notificationPrefsSchema = z.object({
  lang: z.enum(["bs", "tr"]),
  cityId: z.enum(CITIES.map((c) => c.id) as [string, ...string[]]),
  categories: z.object(
    Object.fromEntries(NOTIFICATION_CATEGORIES.map((c) => [c, z.boolean()])) as Record<NotificationCategory, z.ZodBoolean>,
  ),
  eventOffsets: z
    .array(z.number().int())
    .max(4)
    .refine((a) => a.every((n) => (EVENT_OFFSETS as readonly number[]).includes(n)), "invalid offset"),
  disabledEvents: z.array(eventId).max(EVENTS.length),
  prayers: z.array(z.enum(PRAYER_KEYS)).max(PRAYER_KEYS.length),
  prayerMinutesBefore: z.number().int().min(0).max(60),
  custom: z
    .array(
      z.object({
        id: z.string().regex(/^[a-z0-9-]{1,40}$/),
        eventId,
        daysBefore: z.number().int().min(0).max(30),
        minutes: minute,
      }),
    )
    .max(20),
  quietHours: z.object({ start: minute, end: minute }).nullable(),
});

export type NotificationPrefs = z.infer<typeof notificationPrefsSchema>;

export function defaultNotificationPrefs(lang: "bs" | "tr", cityId: string): NotificationPrefs {
  return {
    lang,
    cityId,
    categories: {
      event: true,
      prayer: false,
      friday: true,
      white_days: true,
      mon_thu: false,
      ramadan_countdown: true,
      sehur: true,
      iftar: true,
      daily_hadith: false,
      daily_dua: false,
      morning_adhkar: false,
      evening_adhkar: false,
    },
    eventOffsets: [7, 3, 1, 0],
    disabledEvents: [],
    prayers: ["fajr", "dhuhr", "asr", "maghrib", "isha"],
    prayerMinutesBefore: 10,
    custom: [],
    quietHours: { start: 22 * 60, end: 7 * 60 },
  };
}
