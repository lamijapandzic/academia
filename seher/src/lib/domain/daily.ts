/** Deterministic "of the day" selection: same item for everyone in a city's day. */
import { diffDays } from "./time";

const EPOCH = "2026-01-01";

/** Stable index for a date; a fixed odd stride spreads neighbouring days apart. */
export function dailyIndex(date: string, length: number, stride = 7): number {
  if (length <= 0) return -1;
  const n = diffDays(EPOCH, date);
  const s = stride % length === 0 || gcd(stride, length) !== 1 ? 1 : stride;
  return (((n * s) % length) + length) % length;
}

function gcd(a: number, b: number): number {
  return b === 0 ? a : gcd(b, a % b);
}

export function itemForDate<T>(date: string, pool: readonly T[]): T | null {
  const i = dailyIndex(date, pool.length);
  return i < 0 ? null : pool[i];
}
