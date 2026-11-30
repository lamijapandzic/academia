import "server-only";
import Anthropic from "@anthropic-ai/sdk";
import type { NextRequest } from "next/server";
import { isSupabaseConfigured } from "@/lib/config";
import { getSupabaseServerClient } from "@/lib/supabase/server";

/**
 * Server-side AI service. The Anthropic key never reaches the browser; every
 * AI feature goes through routes under /api/ai that call this module.
 */

export const AI_MODEL = "claude-opus-5-5";
/** Server-side refusal fallback: the API re-runs a declined request on a suitable model. */
export const FALLBACK_BETA = "server-side-fallback-2026-07-01";

export function aiConfigured(): boolean {
  return Boolean(process.env.ANTHROPIC_API_KEY || process.env.ANTHROPIC_AUTH_TOKEN);
}

let client: Anthropic | null = null;
export function anthropic(): Anthropic {
  client ??= new Anthropic({ maxRetries: 2, timeout: 120_000 });
  return client;
}

/* ------------------------------------------------------------------ */
/* Access control and limits                                            */
/* ------------------------------------------------------------------ */

const PER_MINUTE = Number(process.env.AI_REQUESTS_PER_MINUTE ?? 10);
const PER_DAY = Number(process.env.AI_REQUESTS_PER_DAY ?? 150);
const minute = new Map<string, number[]>();
const day = new Map<string, { date: string; count: number }>();

export type AiAccess = { ok: true; key: string } | { ok: false; status: number; error: string };

/**
 * Decides whether this request may use the operator's AI key.
 * - Cross-origin requests are rejected.
 * - With Supabase configured, a signed-in user is required. Browser-only
 *   (local/demo) workspaces on a hosted deployment are refused unless the
 *   operator sets AI_ALLOW_LOCAL_WORKSPACES=true.
 * - Without Supabase (a self-hosted single-user install), requests are allowed.
 * Limits are per user (or per IP) and per server instance.
 */
export async function authorizeAi(request: NextRequest): Promise<AiAccess> {
  if (!aiConfigured()) return { ok: false, status: 503, error: "AI isn't configured on this server. The operator needs to set ANTHROPIC_API_KEY." };
  const origin = request.headers.get("origin");
  if (origin && origin !== request.nextUrl.origin) return { ok: false, status: 403, error: "Cross-origin request rejected" };

  let key = `ip:${request.headers.get("x-forwarded-for")?.split(",")[0]?.trim() || "local"}`;
  if (isSupabaseConfigured) {
    const supabase = await getSupabaseServerClient();
    const { data } = await supabase.auth.getUser();
    if (data.user) key = `user:${data.user.id}`;
    else if (process.env.AI_ALLOW_LOCAL_WORKSPACES !== "true") return { ok: false, status: 401, error: "Sign in to use AI features. Browser-only workspaces can't use this server's AI." };
  }

  const now = Date.now();
  const recent = (minute.get(key) ?? []).filter((t) => now - t < 60_000);
  if (recent.length >= PER_MINUTE) return { ok: false, status: 429, error: "Too many AI requests in a minute. Wait a moment and try again." };
  const today = new Date().toISOString().slice(0, 10);
  const d = day.get(key);
  const count = d?.date === today ? d.count : 0;
  if (count >= PER_DAY) return { ok: false, status: 429, error: `Daily AI limit reached (${PER_DAY} requests). It resets at midnight UTC.` };
  minute.set(key, [...recent, now]);
  day.set(key, { date: today, count: count + 1 });
  return { ok: true, key };
}

/** Maps SDK errors to safe messages (never leaks the key or raw upstream errors). */
export function aiErrorResponse(err: unknown): { status: number; error: string } {
  if (err instanceof Anthropic.RateLimitError) return { status: 429, error: "The AI service is busy. Try again in a minute." };
  if (err instanceof Anthropic.AuthenticationError || err instanceof Anthropic.PermissionDeniedError) return { status: 503, error: "The server's AI key was rejected. The operator needs to check ANTHROPIC_API_KEY." };
  if (err instanceof Anthropic.BadRequestError) return { status: 400, error: "The AI service couldn't process this request (it may be too large)." };
  if (err instanceof Anthropic.APIConnectionError) return { status: 502, error: "Couldn't reach the AI service. Try again." };
  if (err instanceof Anthropic.APIError) return { status: 502, error: "The AI service returned an error. Try again." };
  return { status: 500, error: "Something went wrong while talking to the AI service." };
}

export { EXTRACTION_SYSTEM, sourcesBlock, systemPrompt } from "./prompts";
