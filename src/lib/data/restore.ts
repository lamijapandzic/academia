/**
 * Restoring an exported workspace (a backup, or moving a browser-only
 * workspace into an account). Every record gets a new id and every reference
 * is rewritten, so restoring never collides with existing data and can be run
 * more than once. Pure planning lives here; `useRestoreSnapshot` executes it.
 */
import type { WorkspaceSnapshot } from "@/lib/domain/types";
import { ENTITY_SCHEMAS } from "@/lib/domain/schemas";
import type { EntityName } from "./repository";
import { RELATIONS } from "./relations";

/** Tables that are not restored: files aren't in the export, AI logs and notifications are server-side or regenerated. */
export const NOT_RESTORED: EntityName[] = ["documents", "ai_conversations", "ai_messages", "ai_usage", "notifications"];
export const CORE_ORDER = ["academic_years", "semesters", "courses", "instructors", "course_schedules"] as const;
const UUID = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;
const SYSTEM = new Set(["id", "user_id", "created_at", "updated_at"]);

/** Entity tables in an order where every parent comes before its children. */
export function restoreOrder(): EntityName[] {
  const names = (Object.keys(ENTITY_SCHEMAS) as EntityName[]).filter((n) => !NOT_RESTORED.includes(n));
  const deps = new Map(names.map((n) => [n, new Set(RELATIONS.filter((r) => r.child === n && r.parent !== n && names.includes(r.parent as EntityName)).map((r) => r.parent))]));
  const out: EntityName[] = [];
  const done = new Set<string>();
  while (out.length < names.length) {
    const next = names.find((n) => !done.has(n) && [...deps.get(n)!].every((p) => done.has(p)));
    if (!next) throw new Error("Cyclic table dependencies");
    out.push(next);
    done.add(next);
  }
  return out;
}

/** Columns of a table that point at another row of the same table (filled in after insert). */
export function selfReferences(name: string): string[] {
  return RELATIONS.filter((r) => r.child === name && r.parent === name).map((r) => r.column);
}

/**
 * Rewrites a row for insertion: drops system columns, maps every referenced id
 * to its new id, and clears references to records that aren't restored.
 */
export function remapRow(row: Record<string, unknown>, ids: Map<string, string>, clear: string[] = []): Record<string, unknown> {
  const out: Record<string, unknown> = {};
  for (const [k, v] of Object.entries(row)) {
    if (SYSTEM.has(k)) continue;
    if (clear.includes(k)) out[k] = null;
    else if (typeof v === "string" && UUID.test(v)) out[k] = ids.get(v) ?? (k.endsWith("_id") ? null : v);
    else if (Array.isArray(v) && v.every((x) => typeof x === "string" && UUID.test(x))) out[k] = v.map((x) => ids.get(x)).filter(Boolean);
    else out[k] = v;
  }
  return out;
}

/** Rows within a table ordered so a row's self-referenced parent is inserted first (when present). */
export function orderWithinTable(rows: Record<string, unknown>[], selfCols: string[]): Record<string, unknown>[] {
  if (!selfCols.length) return rows;
  const byId = new Map(rows.map((r) => [r.id as string, r]));
  const out: Record<string, unknown>[] = [];
  const seen = new Set<string>();
  const visit = (r: Record<string, unknown>, depth = 0) => {
    if (seen.has(r.id as string) || depth > rows.length) return;
    for (const c of selfCols) {
      const p = byId.get(r[c] as string);
      if (p) visit(p, depth + 1);
    }
    seen.add(r.id as string);
    out.push(r);
  };
  rows.forEach((r) => visit(r));
  return out;
}

export interface RestoreSummary {
  counts: Record<string, number>;
  total: number;
  skipped: string[];
}

export function summarise(snapshot: WorkspaceSnapshot): RestoreSummary {
  const counts: Record<string, number> = {};
  const s = snapshot as unknown as Record<string, unknown>;
  for (const n of [...CORE_ORDER, ...restoreOrder()]) {
    const rows = s[n];
    if (Array.isArray(rows) && rows.length) counts[n] = rows.length;
  }
  const skipped = NOT_RESTORED.filter((n) => Array.isArray(s[n]) && (s[n] as unknown[]).length);
  return { counts, total: Object.values(counts).reduce((a, b) => a + b, 0), skipped };
}

/** Light validation of a parsed export file. */
export function asSnapshot(value: unknown): WorkspaceSnapshot {
  const v = value as Partial<WorkspaceSnapshot> | null;
  if (!v || typeof v !== "object" || v.version !== 1 || !Array.isArray(v.semesters) || !Array.isArray(v.courses)) {
    throw new Error("This isn't an Academia export file (version 1).");
  }
  return v as WorkspaceSnapshot;
}
