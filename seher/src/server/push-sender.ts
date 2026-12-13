import { generateRequestDetails } from "web-push";
import type { NotificationCategory } from "@/lib/domain/notification-prefs";

export interface PushSubscriptionRow {
  id: string;
  endpoint: string;
  p256dh: string;
  auth: string;
}

export interface PushResult {
  status: number | null;
  error?: string;
}

export type PushSender = (
  sub: PushSubscriptionRow,
  payload: object,
  opts: { category: NotificationCategory },
) => Promise<PushResult>;

/** TTL: how long a push service may hold the message for an offline device. */
function ttlFor(category: NotificationCategory): number {
  return category === "prayer" || category === "sehur" || category === "iftar" ? 15 * 60 : 6 * 3600;
}

/**
 * Encrypts (RFC 8291, aes128gcm) and signs (VAPID, RFC 8292) with `web-push`,
 * then delivers with fetch so the transport is injectable for tests.
 */
export function createPushSender(
  vapid: { publicKey: string; privateKey: string; subject: string },
  fetchImpl: typeof fetch = fetch,
): PushSender {
  return async (sub, payload, { category }) => {
    let details;
    try {
      details = generateRequestDetails({ endpoint: sub.endpoint, keys: { p256dh: sub.p256dh, auth: sub.auth } }, JSON.stringify(payload), {
        vapidDetails: vapid,
        TTL: ttlFor(category),
        urgency: category === "prayer" || category === "sehur" ? "high" : "normal",
        contentEncoding: "aes128gcm",
      });
    } catch (e) {
      // Malformed subscription keys: permanent failure for this subscription.
      return { status: 400, error: e instanceof Error ? e.message : "invalid subscription" };
    }
    try {
      const res = await fetchImpl(details.endpoint, {
        method: "POST",
        headers: details.headers as Record<string, string>,
        body: details.body ? new Uint8Array(details.body) : undefined,
        signal: AbortSignal.timeout(10000),
      });
      return res.ok ? { status: res.status } : { status: res.status, error: (await res.text().catch(() => "")).slice(0, 300) };
    } catch (e) {
      return { status: null, error: e instanceof Error ? e.message : "network error" };
    }
  };
}
