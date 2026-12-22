import type { Verification } from "./types";

/**
 * "production" (the default): only content a named reviewer approved AND
 * published is shown or sent as a notification.
 * "preview" (only when NEXT_PUBLIC_CONTENT_MODE=preview, for reviewers and
 * tests, and the deployed app since the owner chose it – see next.config.ts):
 * content awaiting verification is shown too, always with its label.
 * Notifications always use production mode (server/scheduler.ts).
 * Defaulting to production means a forgotten setting never publishes
 * unreviewed religious texts.
 */
export const CONTENT_MODE: "preview" | "production" =
  process.env.NEXT_PUBLIC_CONTENT_MODE === "preview" ? "preview" : "production";

export function isVisible(v: Verification, mode: "preview" | "production" = CONTENT_MODE): boolean {
  if (v.status === "published") return true;
  if (mode === "production") return false;
  return v.status === "awaiting_verification" || v.status === "verified";
}
