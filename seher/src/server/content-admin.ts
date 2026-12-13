import type { Pool } from "pg";
import { z } from "zod";
import { registry } from "@/content/registry";
import type { Published } from "@/content/review";
import { EVENTS, occurrencesForHijriYear, type EventId, type VerifiedDate } from "@/lib/domain/events";
import { diffDays } from "@/lib/domain/time";
import { hasRole, withActor, type StaffUser } from "./auth";

export type ContentStatus = "draft" | "awaiting_verification" | "verified" | "published" | "archived";

// ── Registry sync ────────────────────────────────────────────────────────

export interface SyncResult {
  added: number;
  changed: number;
  unchanged: number;
  orphaned: string[];
}

/**
 * Copies every reviewable text from the code into `content_items`. New texts
 * start as "awaiting_verification"; a text whose checksum changed goes back to
 * review (database trigger) — an approval never carries over to new wording.
 */
export async function syncRegistry(pool: Pool, actorId: string): Promise<SyncResult> {
  const entries = registry();
  return withActor(pool, actorId, async (c) => {
    let added = 0, changed = 0, unchanged = 0;
    for (const e of entries) {
      const { rows } = await c.query<{ inserted: boolean }>(
        `insert into content_items (key, kind, title, checksum, body, arabic, transliteration, reference, grading, evidence, status)
         values ($1, $2, $3, $4, $5, $6, $7, $8, $9, $10, 'awaiting_verification')
         on conflict (key) do update set title = excluded.title, checksum = excluded.checksum, body = excluded.body,
               arabic = excluded.arabic, transliteration = excluded.transliteration, reference = excluded.reference,
               grading = excluded.grading, evidence = excluded.evidence
          where content_items.checksum is distinct from excluded.checksum
         returning (xmax = 0) as inserted`,
        [e.key, e.kind, e.title, e.checksum, JSON.stringify(e.content), e.arabic, e.transliteration, e.reference, e.grading, e.evidence],
      );
      if (!rows[0]) {
        // Same text: keep the review, but pick up a changed list title.
        await c.query("update content_items set title = $2 where key = $1 and title is distinct from $2", [e.key, e.title]);
        unchanged++;
        continue;
      }
      if (rows[0].inserted) added++;
      else changed++;
      for (const lang of ["bs", "tr"] as const) {
        await c.query(
          `insert into content_translations (item_id, lang, body, explanation, status)
           select id, $2, $3, $4, status from content_items where key = $1
           on conflict (item_id, lang) do update set body = excluded.body, explanation = excluded.explanation, status = excluded.status`,
          [e.key, lang, e[lang].body, e[lang].explanation],
        );
      }
    }
    const keys = entries.map((e) => e.key);
    const { rows: orphans } = await c.query<{ key: string }>("select key from content_items where key is not null and status <> 'archived' and not (key = any($1))", [keys]);
    return { added, changed, unchanged, orphaned: orphans.map((o) => o.key) };
  });
}

// ── Review workflow ──────────────────────────────────────────────────────

export const TRANSITIONS = {
  approve: { from: ["awaiting_verification"], to: "verified", role: "reviewer" },
  request_changes: { from: ["awaiting_verification", "verified"], to: "draft", role: "reviewer" },
  publish: { from: ["verified"], to: "published", role: "reviewer" },
  unpublish: { from: ["published"], to: "awaiting_verification", role: "reviewer" },
  archive: { from: ["draft", "awaiting_verification", "verified", "published"], to: "archived", role: "admin" },
  resubmit: { from: ["draft", "archived"], to: "awaiting_verification", role: "editor" },
} as const satisfies Record<string, { from: readonly ContentStatus[]; to: ContentStatus; role: StaffUser["role"] }>;
export type Action = keyof typeof TRANSITIONS;

export const transitionSchema = z.object({
  key: z.string().regex(/^[a-z_]+:[a-z0-9-]+$/),
  action: z.enum(Object.keys(TRANSITIONS) as [Action, ...Action[]]),
  note: z.string().trim().max(2000).optional(),
});

export type TransitionResult = { ok: true; status: ContentStatus } | { ok: false; error: "forbidden" | "not_found" | "invalid_state" | "note_required" | "stale" };

export async function transition(pool: Pool, user: StaffUser, input: z.infer<typeof transitionSchema>): Promise<TransitionResult> {
  const rule = TRANSITIONS[input.action];
  if (!hasRole(user, rule.role)) return { ok: false, error: "forbidden" };
  if ((input.action === "request_changes" || input.action === "unpublish") && !input.note) return { ok: false, error: "note_required" };
  return withActor(pool, user.id, async (c) => {
    const { rows } = await c.query<{ id: string; status: ContentStatus; checksum: string }>("select id, status, checksum from content_items where key = $1 for update", [input.key]);
    const item = rows[0];
    if (!item) return { ok: false, error: "not_found" };
    if (!(rule.from as readonly ContentStatus[]).includes(item.status)) return { ok: false, error: "invalid_state" };
    // The text in the database must still be the text in the code (sync first).
    const code = registry().find((e) => e.key === input.key);
    if (!code || code.checksum !== item.checksum) return { ok: false, error: "stale" };
    if (input.action === "approve" || input.action === "request_changes") {
      await c.query("insert into verifications (item_id, decision, note, checksum) values ($1, $2, $3, $4)", [
        item.id,
        input.action === "approve" ? "approve" : "request_changes",
        input.note ?? null,
        item.checksum,
      ]);
    }
    await c.query("update content_items set status = $2 where id = $1", [item.id, rule.to]);
    await c.query("update content_translations set status = $2 where item_id = $1", [item.id, rule.to]);
    // What may be sent changed: let every device re-plan on the next cron tick.
    if (item.status === "published" || rule.to === "published") await c.query("update devices set planned_at = null");
    return { ok: true, status: rule.to };
  });
}

// ── Reading ──────────────────────────────────────────────────────────────

export async function publishedMap(db: Pick<Pool, "query">): Promise<Published> {
  const { rows } = await db.query<{ key: string; checksum: string }>("select key, checksum from content_items where status = 'published' and key is not null and checksum is not null");
  return Object.fromEntries(rows.map((r) => [r.key, r.checksum]));
}

export async function listContent(pool: Pool, f: { kind?: string; status?: string; q?: string }) {
  const { rows } = await pool.query(
    `select c.key, c.kind, c.title, c.status, c.reference, c.updated_at,
            (select json_build_object('decision', v.decision, 'at', v.at, 'by', s.display_name)
               from verifications v join staff s on s.user_id = v.reviewer_id
              where v.item_id = c.id order by v.at desc limit 1) as last_review
       from content_items c
      where c.key is not null
        and ($1::text is null or c.kind = $1)
        and ($2::text is null or c.status::text = $2)
        and ($3::text is null or c.title ilike '%' || $3 || '%' or c.key ilike '%' || $3 || '%' or c.reference ilike '%' || $3 || '%')
      order by case c.status when 'awaiting_verification' then 0 when 'verified' then 1 when 'draft' then 2 when 'published' then 3 else 4 end, c.kind, c.key
      limit 300`,
    [f.kind || null, f.status || null, f.q?.trim() || null],
  );
  return rows;
}

export async function getContent(pool: Pool, key: string) {
  const { rows } = await pool.query(
    `select c.id, c.key, c.kind, c.title, c.status, c.checksum, c.body, c.arabic, c.transliteration, c.reference, c.grading, c.evidence, c.updated_at
       from content_items c where c.key = $1`,
    [key],
  );
  const item = rows[0];
  if (!item) return null;
  const [reviews, history, translations] = await Promise.all([
    pool.query(
      `select v.decision, v.note, v.at, v.checksum, s.display_name as reviewer from verifications v join staff s on s.user_id = v.reviewer_id
        where v.item_id = $1 order by v.at desc`,
      [item.id],
    ),
    pool.query(
      `select a.action, a.at, s.display_name as actor, a.before->>'status' as from_status, a.after->>'status' as to_status
         from audit_log a left join staff s on s.user_id = a.actor
        where a.table_name = 'content_items' and a.row_id = $1 order by a.at desc limit 50`,
      [key],
    ),
    pool.query("select lang, body, explanation from content_translations where item_id = $1 order by lang", [item.id]),
  ]);
  const code = registry().find((e) => e.key === key);
  delete item.id;
  return { ...item, translations: translations.rows, reviews: reviews.rows, history: history.rows, inCode: Boolean(code), codeChanged: code ? code.checksum !== item.checksum : false };
}

export async function dashboard(pool: Pool) {
  const [content, jobs, devices] = await Promise.all([
    pool.query<{ kind: string; status: ContentStatus; n: number }>("select kind, status, count(*)::int as n from content_items where key is not null group by 1, 2"),
    pool.query<{ state: string; n: number }>("select state, count(*)::int as n from notification_jobs where send_at > now() - interval '24 hours' group by 1"),
    pool.query<{ devices: number; subs: number }>("select (select count(*)::int from devices) as devices, (select count(*)::int from push_subscriptions where expired_at is null) as subs"),
  ]);
  return { content: content.rows, jobs24h: jobs.rows, ...devices.rows[0] };
}

export async function auditLog(pool: Pool, before: number | null, limit = 50) {
  const { rows } = await pool.query(
    `select a.id, a.table_name, a.row_id, a.action, a.at, s.display_name as actor,
            a.before->>'status' as from_status, a.after->>'status' as to_status
       from audit_log a left join staff s on s.user_id = a.actor
      where ($1::bigint is null or a.id < $1) order by a.id desc limit $2`,
    [before, limit],
  );
  return rows;
}

// ── Official dates ───────────────────────────────────────────────────────

const eventIds = EVENTS.filter((e) => e.id !== "white-days").map((e) => e.id) as [EventId, ...EventId[]];
export const dateSchema = z.object({
  eventId: z.enum(eventIds),
  country: z.enum(["BA", "TR"]),
  hijriYear: z.number().int().min(1440).max(1500),
  date: z.string().regex(/^\d{4}-\d{2}-\d{2}$/),
  status: z.enum(["announced", "confirmed"]),
  authorityRef: z.string().trim().min(5).max(300),
});
export const revertSchema = dateSchema.pick({ eventId: true, country: true, hijriYear: true });

/** Computed estimate (no overrides), used as a plausibility check for typed dates. */
export function estimateFor(eventId: EventId, country: "BA" | "TR", hijriYear: number): string {
  return occurrencesForHijriYear(hijriYear, country, []).find((o) => o.eventId === eventId)!.start;
}

export async function recordDate(pool: Pool, user: StaffUser, d: z.infer<typeof dateSchema>): Promise<{ ok: true } | { ok: false; error: "forbidden" | "implausible" }> {
  if (!hasRole(user, "reviewer")) return { ok: false, error: "forbidden" };
  // Authorities differ from the astronomical estimate by a day or two at most.
  if (Math.abs(diffDays(estimateFor(d.eventId, d.country, d.hijriYear), d.date)) > 3) return { ok: false, error: "implausible" };
  await withActor(pool, user.id, (c) =>
    c.query(
      `insert into event_occurrences (event_slug, country, hijri_year, gregorian_date, status, authority_ref, verified_by, verified_at)
       values ($1, $2, $3, $4, $5, $6, $7, now())
       on conflict (event_slug, country, hijri_year) do update
         set gregorian_date = excluded.gregorian_date, status = excluded.status, authority_ref = excluded.authority_ref,
             verified_by = excluded.verified_by, verified_at = excluded.verified_at`,
      [d.eventId, d.country, d.hijriYear, d.date, d.status, d.authorityRef, user.id],
    ),
  );
  return { ok: true };
}

export async function revertDate(pool: Pool, user: StaffUser, d: z.infer<typeof revertSchema>): Promise<{ ok: boolean; error?: "forbidden" }> {
  if (!hasRole(user, "reviewer")) return { ok: false, error: "forbidden" };
  await withActor(pool, user.id, (c) =>
    c.query(
      `update event_occurrences set status = 'estimated', gregorian_date = $4, authority_ref = null, verified_by = null, verified_at = null
        where event_slug = $1 and country = $2 and hijri_year = $3`,
      [d.eventId, d.country, d.hijriYear, estimateFor(d.eventId, d.country, d.hijriYear)],
    ),
  );
  return { ok: true };
}

export async function listDates(pool: Pool) {
  const { rows } = await pool.query(
    `select o.event_slug as "eventId", o.country, o.hijri_year as "hijriYear", to_char(o.gregorian_date, 'YYYY-MM-DD') as date,
            o.status, o.authority_ref as "authorityRef", o.verified_at as "verifiedAt", s.display_name as "verifiedBy"
       from event_occurrences o left join staff s on s.user_id = o.verified_by
      where o.status <> 'estimated' order by o.gregorian_date desc limit 200`,
  );
  return rows as (VerifiedDate & { verifiedBy: string | null })[];
}
