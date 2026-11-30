import { NextResponse } from "next/server";
import { isSupabaseConfigured } from "@/lib/config";
import { AI_MODEL, aiConfigured } from "@/lib/ai/server";

/** Whether AI features can be used, so the UI can label them honestly. Never reveals the key. */
export async function GET() {
  return NextResponse.json({
    configured: aiConfigured(),
    model: AI_MODEL,
    requiresAccount: isSupabaseConfigured && process.env.AI_ALLOW_LOCAL_WORKSPACES !== "true",
  });
}
