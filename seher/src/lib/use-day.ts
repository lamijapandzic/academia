"use client";

import { useMemo } from "react";
import { cityById, type City } from "@/lib/domain/cities";
import { currentPrayer, nextPrayer, prayerDay } from "@/lib/domain/prayer";
import { addDays, wallClock } from "@/lib/domain/time";
import { useOfficial } from "@/lib/official-times-client";
import { usePrefs } from "@/lib/prefs";
import { useNow } from "@/lib/use-now";

export function useCity(): City | null {
  const prefs = usePrefs();
  return cityById(prefs?.cityId) ?? null;
}

/** Everything that depends on "now" in the selected city's time zone. */
export function useDay() {
  const city = useCity();
  const now = useNow(1000);
  const date = now && city ? wallClock(now, city.timeZone).date : null;
  const { official, status: officialStatus } = useOfficial(city);
  const days = useMemo(() => {
    if (!city || !date) return null;
    return { today: prayerDay(city, date, official), tomorrow: prayerDay(city, addDays(date, 1), official) };
  }, [city, date, official]);
  if (!city || !now || !date || !days) return null;
  const wall = wallClock(now, city.timeZone);
  return {
    city,
    now,
    wall,
    official,
    officialStatus,
    today: days.today,
    tomorrow: days.tomorrow,
    next: nextPrayer(city, days.today, days.tomorrow, now),
    current: currentPrayer(city, days.today, now),
  };
}
