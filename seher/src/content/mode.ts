import type { Verification } from "./types";

/**
 * "production": only content a named reviewer approved AND published is shown.
 * "preview" (default for development and review builds): content awaiting
 * verification is shown too, always with its status label.
 */
export const CONTENT_MODE: "preview" | "production" =
  process.env.NEXT_PUBLIC_CONTENT_MODE === "production" ? "production" : "preview";

export function isVisible(v: Verification, mode: "preview" | "production" = CONTENT_MODE): boolean {
  if (v.status === "published") return true;
  if (mode === "production") return false;
  return v.status === "awaiting_verification" || v.status === "verified";
}
