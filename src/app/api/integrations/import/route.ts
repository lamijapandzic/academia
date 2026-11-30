import { NextResponse, type NextRequest } from "next/server";
import { z } from "zod";
import { isSupabaseConfigured } from "@/lib/config";
import { fromCanvas, fromMoodle, type LmsAssignment } from "@/lib/domain/ecosystem";
import { SafeFetchError, safeGet } from "@/lib/integrations/safe-fetch";
import { getSupabaseServerClient } from "@/lib/supabase/server";

/**
 * Pulls data from an external system the student names (ICS feed, Canvas,
 * Moodle) and returns it for review. Tokens are used for this one request and
 * never stored or logged. Nothing is written here — the client saves what the
 * student confirms.
 */
const body = z.discriminatedUnion("provider", [
  z.object({ provider: z.literal("ics"), url: z.string().max(2000) }),
  z.object({ provider: z.literal("canvas"), baseUrl: z.string().max(500), token: z.string().min(8).max(500) }),
  z.object({ provider: z.literal("moodle"), baseUrl: z.string().max(500), token: z.string().min(8).max(500) }),
]);

const hits = new Map<string, number[]>();

export async function POST(request: NextRequest) {
  const origin = request.headers.get("origin");
  if (origin && origin !== request.nextUrl.origin) return NextResponse.json({ error: "Cross-origin request rejected" }, { status: 403 });
  let key = `ip:${request.headers.get("x-forwarded-for")?.split(",")[0]?.trim() || "local"}`;
  if (isSupabaseConfigured) {
    const { data } = await (await getSupabaseServerClient()).auth.getUser();
    if (data.user) key = `user:${data.user.id}`;
  }
  const now = Date.now();
  const recent = (hits.get(key) ?? []).filter((t) => now - t < 60_000);
  if (recent.length >= 10) return NextResponse.json({ error: "Too many imports in a minute. Wait a moment." }, { status: 429 });
  hits.set(key, [...recent, now]);

  const parsed = body.safeParse(await request.json().catch(() => null));
  if (!parsed.success) return NextResponse.json({ error: "Invalid request" }, { status: 400 });
  const input = parsed.data;
  try {
    if (input.provider === "ics") {
      const res = await safeGet(input.url, { headers: { accept: "text/calendar, text/plain;q=0.5" } });
      if (res.status !== 200) return NextResponse.json({ error: `The calendar server answered ${res.status}.` }, { status: 502 });
      if (!res.body.includes("BEGIN:VCALENDAR")) return NextResponse.json({ error: "That address didn't return a calendar (.ics) file." }, { status: 422 });
      return NextResponse.json({ ics: res.body });
    }
    const base = input.baseUrl.trim().replace(/\/+$/, "");
    let items: LmsAssignment[] = [];
    if (input.provider === "canvas") {
      const auth = { authorization: `Bearer ${input.token}`, accept: "application/json" };
      const cr = await safeGet(`${base}/api/v1/courses?enrollment_state=active&per_page=50`, { headers: auth });
      if (cr.status === 401 || cr.status === 403) return NextResponse.json({ error: "Canvas rejected the access token." }, { status: 401 });
      if (cr.status !== 200) return NextResponse.json({ error: `Canvas answered ${cr.status}.` }, { status: 502 });
      const courses = z.array(z.object({ id: z.union([z.number(), z.string()]), name: z.string().default("Course") }).passthrough()).parse(JSON.parse(cr.body)).slice(0, 30);
      for (const c of courses) {
        const ar = await safeGet(`${base}/api/v1/courses/${encodeURIComponent(String(c.id))}/assignments?per_page=100&order_by=due_at`, { headers: auth });
        if (ar.status !== 200) continue;
        const rows = z
          .array(z.object({ id: z.union([z.number(), z.string()]), name: z.string(), due_at: z.string().nullable().default(null), points_possible: z.number().nullable().default(null), html_url: z.string().nullable().optional() }).passthrough())
          .parse(JSON.parse(ar.body));
        items.push(...fromCanvas(c, rows));
      }
    } else {
      const res = await safeGet(`${base}/webservice/rest/server.php?wstoken=${encodeURIComponent(input.token)}&wsfunction=mod_assign_get_assignments&moodlewsrestformat=json`, { headers: { accept: "application/json" } });
      if (res.status !== 200) return NextResponse.json({ error: `Moodle answered ${res.status}.` }, { status: 502 });
      const json = JSON.parse(res.body) as { exception?: string; message?: string };
      if (json.exception) return NextResponse.json({ error: `Moodle: ${String(json.message ?? json.exception).slice(0, 200)}` }, { status: 401 });
      const data = z
        .object({ courses: z.array(z.object({ id: z.number(), fullname: z.string(), assignments: z.array(z.object({ id: z.number(), name: z.string(), duedate: z.number().default(0), grade: z.number().default(0) }).passthrough()).default([]) }).passthrough()) })
        .parse(json);
      items = fromMoodle(data.courses, base);
    }
    return NextResponse.json({ items: items.slice(0, 500) });
  } catch (e) {
    if (e instanceof SafeFetchError) return NextResponse.json({ error: e.message }, { status: 422 });
    if (e instanceof z.ZodError || e instanceof SyntaxError) return NextResponse.json({ error: "The server returned data in an unexpected format." }, { status: 502 });
    return NextResponse.json({ error: "Import failed." }, { status: 502 });
  }
}
