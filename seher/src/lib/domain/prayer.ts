/**
 * Prayer times for a city and date. Official tables (IZ BiH via vaktija.ba,
 * Diyanet) are used whenever they cover the date; the astronomical estimate is
 * only a labelled fallback until the official table has been loaded once.
 */
import type { City } from "./cities";
import { officialMinutes, type OfficialTimes } from "./official-times";
import { calculatePrayerTimes, PRAYER_KEYS, type PrayerKey } from "./prayer-calc";
import { zonedInstant, zoneOffsetMinutes } from "./time";

export type PrayerSource = "official-izbih" | "official-diyanet" | "calculated";

export interface PrayerDay {
  date: string;
  cityId: string;
  source: PrayerSource;
  method: string;
  times: Record<PrayerKey, number | null>;
}

export function prayerDay(city: City, date: string, official?: OfficialTimes | null): PrayerDay {
  const fromTable = official && official.provider === city.official.provider && official.locationId === city.official.id ? officialMinutes(official, date) : null;
  if (fromTable) {
    const izbih = official!.provider === "vaktija.ba";
    return {
      date,
      cityId: city.id,
      source: izbih ? "official-izbih" : "official-diyanet",
      method: izbih ? "IZ BiH (vaktija.ba)" : "Diyanet İşleri Başkanlığı",
      times: fromTable,
    };
  }
  // Offset at local noon of that date, so DST transition days use the right zone offset.
  const offset = zoneOffsetMinutes(zonedInstant(date, 12 * 60, city.timeZone), city.timeZone);
  return {
    date,
    cityId: city.id,
    source: "calculated",
    method: "MWL 18°/17°",
    times: calculatePrayerTimes(date, city.lat, city.lon, offset),
  };
}

export interface NextPrayer {
  key: PrayerKey;
  at: Date;
  /** true when the next prayer is tomorrow's fajr */
  tomorrow: boolean;
}

/** The next prayer (sunrise counted) strictly after `now`. */
export function nextPrayer(city: City, today: PrayerDay, tomorrow: PrayerDay, now: Date): NextPrayer | null {
  for (const key of PRAYER_KEYS) {
    const m = today.times[key];
    if (m == null) continue;
    const at = zonedInstant(today.date, m, city.timeZone);
    if (at.getTime() > now.getTime()) return { key, at, tomorrow: false };
  }
  const f = tomorrow.times.fajr;
  return f == null ? null : { key: "fajr", at: zonedInstant(tomorrow.date, f, city.timeZone), tomorrow: true };
}

/**
 * The prayer whose time is currently running: null before today's fajr and
 * between sunrise and dhuhr (no obligatory prayer's time is running then).
 */
export function currentPrayer(city: City, today: PrayerDay, now: Date): PrayerKey | null {
  let current: PrayerKey | null = null;
  for (const key of PRAYER_KEYS) {
    const m = today.times[key];
    if (m == null) continue;
    if (zonedInstant(today.date, m, city.timeZone).getTime() <= now.getTime()) current = key;
  }
  return current === "sunrise" ? null : current;
}
