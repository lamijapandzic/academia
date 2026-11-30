import "server-only";
import { lookup as dnsLookup, type LookupAddress } from "node:dns";
import { request } from "node:https";
import type { LookupFunction } from "node:net";
import { checkExternalUrl, isBlockedAddress } from "./address";

export class SafeFetchError extends Error {}

/**
 * Validates every resolved address at connect time (so DNS rebinding can't
 * swap in a private address after the check).
 */
const guardedLookup: LookupFunction = (hostname, options, callback) => {
  dnsLookup(hostname, { ...options, all: true }, (err, addresses) => {
    if (err) return callback(err, "", 4);
    const list = addresses as LookupAddress[];
    if (!list.length || list.some((a) => isBlockedAddress(a.address))) return callback(new SafeFetchError("That host resolves to a private or local network address."), "", 4);
    if ((options as { all?: boolean }).all) return (callback as unknown as (e: null, a: LookupAddress[]) => void)(null, list);
    callback(null, list[0]!.address, list[0]!.family);
  });
};

/**
 * GET an external HTTPS resource on behalf of the user: https only, no
 * redirects, public addresses only, 10 s timeout, size-capped. Never logs
 * headers (they may carry the user's LMS token).
 */
export function safeGet(rawUrl: string, { headers = {}, maxBytes = 2 * 1024 * 1024, timeoutMs = 10_000 }: { headers?: Record<string, string>; maxBytes?: number; timeoutMs?: number } = {}): Promise<{ status: number; contentType: string; body: string }> {
  const checked = checkExternalUrl(rawUrl);
  if ("error" in checked) return Promise.reject(new SafeFetchError(checked.error));
  const url = checked.url;
  return new Promise((resolve, reject) => {
    const req = request(url, { method: "GET", headers: { "user-agent": "Academia-Integrations/1.0", accept: "*/*", ...headers }, lookup: guardedLookup, timeout: timeoutMs }, (res) => {
      const status = res.statusCode ?? 0;
      if (status >= 300 && status < 400) {
        res.resume();
        return reject(new SafeFetchError("The server answered with a redirect. Use the final address directly."));
      }
      const chunks: Buffer[] = [];
      let size = 0;
      res.on("data", (c: Buffer) => {
        size += c.length;
        if (size > maxBytes) {
          req.destroy();
          reject(new SafeFetchError(`The response is larger than ${Math.round(maxBytes / 1024 / 1024)} MB.`));
        } else chunks.push(c);
      });
      res.on("end", () => resolve({ status, contentType: String(res.headers["content-type"] ?? ""), body: Buffer.concat(chunks).toString("utf8") }));
      res.on("error", (e) => reject(e));
    });
    req.on("timeout", () => req.destroy(new SafeFetchError("The server took too long to answer.")));
    req.on("error", (e) => reject(e instanceof SafeFetchError ? e : new SafeFetchError("Couldn't reach that server.")));
    req.end();
  });
}
