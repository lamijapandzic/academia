import { NextResponse, type NextRequest } from "next/server";
import { z } from "zod";
import { clientIp, createLimiter, isCrossOrigin } from "@/lib/security/rate-limit";
import { IUS_SYLLABUS_URL, parseIusSyllabus } from "@/lib/universities/ius/syllabus-parser";

/**
 * Fetches one public IUS E-Campus syllabus page and returns structured data.
 * Only https://ecampus.ius.edu.ba/syllabus/<slug> URLs are accepted (no
 * open proxy), responses are size-limited, and requests are rate-limited and
 * cached so E-Campus' crawl-delay is respected. Nothing is stored server-side.
 */
const MAX_BYTES = 3 * 1024 * 1024;
const CACHE_MS = 60 * 60_000;
const WINDOW_MS = 60_000;
const PER_CLIENT_LIMIT = 6;
const MIN_UPSTREAM_GAP_MS = 10_000; // robots.txt Crawl-delay: 10

const cache = new Map<string, { at: number; body: unknown }>();
const limiter = createLimiter({ windowMs: WINDOW_MS, max: PER_CLIENT_LIMIT });
let lastUpstream = 0;

const bodySchema = z.object({ url: z.string().trim().max(300) });

export async function POST(request: NextRequest) {
  if (isCrossOrigin(request.headers, request.nextUrl.origin)) return NextResponse.json({ error: "Cross-origin request rejected" }, { status: 403 });
  const parsed = bodySchema.safeParse(await request.json().catch(() => null));
  if (!parsed.success) return NextResponse.json({ error: "Send a syllabus URL." }, { status: 400 });
  const url = parsed.data.url.replace(/\/$/, "");
  if (!IUS_SYLLABUS_URL.test(url)) {
    return NextResponse.json({ error: "Use a public IUS E-Campus syllabus link, e.g. https://ecampus.ius.edu.ba/syllabus/math101-calculus-i" }, { status: 400 });
  }

  const cached = cache.get(url);
  if (cached && Date.now() - cached.at < CACHE_MS) return NextResponse.json(cached.body);

  const now = Date.now();
  if (!limiter.check(clientIp(request.headers), now).ok) return NextResponse.json({ error: "Too many imports in a minute. Please wait a moment." }, { status: 429 });
  if (now - lastUpstream < MIN_UPSTREAM_GAP_MS) {
    return NextResponse.json({ error: "E-Campus asks clients to wait 10 seconds between requests. Try again in a few seconds." }, { status: 429, headers: { "Retry-After": "10" } });
  }
  lastUpstream = now;

  let html: string;
  try {
    const res = await fetch(url, {
      headers: { "User-Agent": "AcademiaSyllabusImport/0.1 (+independent student planner)", Accept: "text/html" },
      redirect: "error",
      signal: AbortSignal.timeout(15_000),
    });
    if (!res.ok) return NextResponse.json({ error: `E-Campus returned ${res.status} for that page.` }, { status: 502 });
    const len = Number(res.headers.get("content-length") ?? 0);
    if (len > MAX_BYTES) return NextResponse.json({ error: "That page is unexpectedly large." }, { status: 502 });
    html = await res.text();
    if (html.length > MAX_BYTES) return NextResponse.json({ error: "That page is unexpectedly large." }, { status: 502 });
  } catch {
    return NextResponse.json({ error: "Couldn't reach E-Campus. Check the link or try again later." }, { status: 502 });
  }

  const syllabus = parseIusSyllabus(html);
  const body = { ...syllabus, url, retrieved_at: new Date().toISOString().slice(0, 10) };
  cache.set(url, { at: now, body });
  return NextResponse.json(body);
}
