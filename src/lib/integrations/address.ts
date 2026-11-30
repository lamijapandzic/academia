import { isIP } from "node:net";

/**
 * True when an IP literal points somewhere a server-side fetch must never go:
 * loopback, private ranges, link-local (cloud metadata), CGNAT, multicast,
 * reserved, and their IPv4-mapped IPv6 forms.
 */
export function isBlockedAddress(ip: string): boolean {
  const kind = isIP(ip);
  if (kind === 4) return blockedV4(ip);
  if (kind === 6) {
    const a = ip.toLowerCase();
    const mapped = a.match(/^::ffff:(\d+\.\d+\.\d+\.\d+)$/);
    if (mapped) return blockedV4(mapped[1]!);
    if (/^::ffff:[0-9a-f]{1,4}:[0-9a-f]{1,4}$/.test(a)) {
      const [hi, lo] = a.slice(7).split(":").map((h) => parseInt(h, 16));
      return blockedV4(`${hi! >> 8}.${hi! & 255}.${lo! >> 8}.${lo! & 255}`);
    }
    if (a === "::" || a === "::1") return true;
    const first = parseInt(a.split(":")[0] || "0", 16);
    if ((first & 0xfe00) === 0xfc00) return true; // fc00::/7 unique local
    if ((first & 0xffc0) === 0xfe80) return true; // fe80::/10 link-local
    if ((first & 0xff00) === 0xff00) return true; // multicast
    if (a.startsWith("64:ff9b:") || a.startsWith("2001:db8:") || a.startsWith("100::")) return true;
    return false;
  }
  return true;
}

function blockedV4(ip: string): boolean {
  const [a, b] = ip.split(".").map(Number) as [number, number, number, number];
  return (
    a === 0 ||
    a === 10 ||
    a === 127 ||
    (a === 100 && b >= 64 && b <= 127) ||
    (a === 169 && b === 254) ||
    (a === 172 && b >= 16 && b <= 31) ||
    (a === 192 && b === 168) ||
    (a === 192 && b === 0) ||
    (a === 198 && (b === 18 || b === 19)) ||
    a >= 224
  );
}

/** Validates a user-supplied URL before any network access. Returns an error message or null. */
export function checkExternalUrl(raw: string): { url: URL } | { error: string } {
  let url: URL;
  try {
    url = new URL(raw.trim());
  } catch {
    return { error: "That isn't a valid URL." };
  }
  if (url.protocol === "webcal:") url = new URL(`https:${url.href.slice("webcal:".length)}`);
  if (url.protocol !== "https:") return { error: "Only https:// addresses are allowed." };
  if (url.username || url.password) return { error: "URLs with embedded credentials aren't allowed." };
  if (url.port && url.port !== "443") return { error: "Only the standard HTTPS port is allowed." };
  const host = url.hostname.replace(/^\[|\]$/g, "");
  if (isIP(host)) return isBlockedAddress(host) ? { error: "Private and local network addresses aren't allowed." } : { url };
  if (!host.includes(".") || /\.(local|localhost|internal|lan|home|corp)$/i.test(host) || host === "localhost") return { error: "Private and local network addresses aren't allowed." };
  return { url };
}
