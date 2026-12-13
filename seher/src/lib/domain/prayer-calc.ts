/**
 * Astronomical prayer-time ESTIMATE (Muslim World League angles: Fajr 18°,
 * Isha 17°, Asr = shadow length 1). Official timetables of the Islamic
 * Community in BiH and of Diyanet apply their own corrections (temkin) and
 * can differ by several minutes — results from here must always be shown as
 * "estimate" and replaced by official data when that source is available.
 */
import { parseISODate } from "./time";

export const PRAYER_KEYS = ["fajr", "sunrise", "dhuhr", "asr", "maghrib", "isha"] as const;
export type PrayerKey = (typeof PRAYER_KEYS)[number];
/** Minutes after local midnight, per prayer. */
export type PrayerMinutes = Record<PrayerKey, number>;

export interface CalcParams {
  fajrAngle: number;
  ishaAngle: number;
  asrFactor: 1 | 2;
}

export const MWL: CalcParams = { fajrAngle: 18, ishaAngle: 17, asrFactor: 1 };

const rad = (d: number) => (d * Math.PI) / 180;
const deg = (r: number) => (r * 180) / Math.PI;
const fix = (a: number, b: number) => ((a % b) + b) % b;

function julianDay(year: number, month: number, day: number): number {
  if (month <= 2) {
    year -= 1;
    month += 12;
  }
  const a = Math.floor(year / 100);
  const b = 2 - a + Math.floor(a / 4);
  return Math.floor(365.25 * (year + 4716)) + Math.floor(30.6001 * (month + 1)) + day + b - 1524.5;
}

function sunPosition(jd: number): { decl: number; eqt: number } {
  const d = jd - 2451545.0;
  const g = fix(357.529 + 0.98560028 * d, 360);
  const q = fix(280.459 + 0.98564736 * d, 360);
  const l = fix(q + 1.915 * Math.sin(rad(g)) + 0.02 * Math.sin(rad(2 * g)), 360);
  const e = 23.439 - 0.00000036 * d;
  const ra = fix(deg(Math.atan2(Math.cos(rad(e)) * Math.sin(rad(l)), Math.cos(rad(l)))) / 15, 24);
  return { decl: deg(Math.asin(Math.sin(rad(e)) * Math.sin(rad(l)))), eqt: q / 15 - ra };
}

/**
 * Prayer times for an ISO date at (lat, lon), in minutes after local midnight
 * for the given UTC offset (minutes). Returns null for a time that does not
 * occur (extreme latitudes); not expected for BiH or Türkiye.
 */
export function calculatePrayerTimes(
  date: string,
  lat: number,
  lon: number,
  utcOffsetMinutes: number,
  params: CalcParams = MWL,
): Record<PrayerKey, number | null> {
  const { year, month, day } = parseISODate(date);
  const jd = julianDay(year, month, day) - lon / (15 * 24);

  const midDay = (t: number) => fix(12 - sunPosition(jd + t / 24).eqt, 24);
  const angleTime = (angle: number, t: number, before: boolean) => {
    const decl = sunPosition(jd + t / 24).decl;
    const cos = (-Math.sin(rad(angle)) - Math.sin(rad(decl)) * Math.sin(rad(lat))) / (Math.cos(rad(decl)) * Math.cos(rad(lat)));
    if (cos < -1 || cos > 1) return NaN;
    const h = deg(Math.acos(cos)) / 15;
    return midDay(t) + (before ? -h : h);
  };
  const asrTime = (t: number) => {
    const decl = sunPosition(jd + t / 24).decl;
    const angle = -deg(Math.atan(1 / (params.asrFactor + Math.tan(rad(Math.abs(lat - decl))))));
    return angleTime(angle, t, false);
  };

  // Two refinement passes, starting from typical local hours.
  let t = { fajr: 5, sunrise: 6, dhuhr: 12, asr: 13, maghrib: 18, isha: 18 };
  for (let i = 0; i < 2; i++) {
    t = {
      fajr: angleTime(params.fajrAngle, t.fajr, true),
      sunrise: angleTime(0.833, t.sunrise, true),
      dhuhr: midDay(t.dhuhr),
      asr: asrTime(t.asr),
      maghrib: angleTime(0.833, t.maghrib, false),
      isha: angleTime(params.ishaAngle, t.isha, false),
    };
  }

  const out = {} as Record<PrayerKey, number | null>;
  for (const key of PRAYER_KEYS) {
    const utcHours = t[key] - lon / 15;
    out[key] = Number.isFinite(utcHours) ? Math.round(utcHours * 60 + utcOffsetMinutes) : null;
  }
  return out;
}
