import type { CalendarItem } from "./calendar";

export interface PositionedItem {
  item: CalendarItem;
  /** Zero-based column within its overlap cluster. */
  lane: number;
  /** Number of columns in the cluster. */
  lanes: number;
  start: number;
  end: number;
}

/**
 * Lays out timed items for one day: overlapping items share the width in
 * columns, non-overlapping items use the full width. Items shorter than
 * `minDuration` are drawn (and laid out) with that height.
 */
export function layoutDay(items: CalendarItem[], minDuration = 20): PositionedItem[] {
  const timed = items
    .filter((i) => !i.all_day && i.start_minutes != null)
    .map((item) => ({ item, start: item.start_minutes!, end: Math.max(item.end_minutes ?? item.start_minutes! + minDuration, item.start_minutes! + minDuration) }))
    .sort((a, b) => a.start - b.start || b.end - a.end);

  const out: PositionedItem[] = [];
  let cluster: { item: CalendarItem; start: number; end: number; lane: number }[] = [];
  let clusterEnd = -1;
  const flush = () => {
    const lanes = Math.max(1, ...cluster.map((c) => c.lane + 1));
    for (const c of cluster) out.push({ ...c, lanes });
    cluster = [];
  };
  for (const t of timed) {
    if (t.start >= clusterEnd && cluster.length) flush();
    const laneEnds: number[] = [];
    for (const c of cluster) laneEnds[c.lane] = Math.max(laneEnds[c.lane] ?? -1, c.end);
    let lane = laneEnds.findIndex((end) => end <= t.start);
    if (lane === -1) lane = laneEnds.length;
    cluster.push({ ...t, lane });
    clusterEnd = Math.max(clusterEnd, t.end);
  }
  if (cluster.length) flush();
  return out;
}

/** Snaps minutes to a step (default 15) and clamps to the day. */
export function snapMinutes(minutes: number, step = 15): number {
  return Math.max(0, Math.min(24 * 60 - step, Math.round(minutes / step) * step));
}
