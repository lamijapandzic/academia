import { describe, expect, it } from "vitest";
import { checkExternalUrl, isBlockedAddress } from "./address";

describe("isBlockedAddress", () => {
  it.each(["127.0.0.1", "10.1.2.3", "172.16.0.1", "172.31.255.255", "192.168.1.1", "169.254.169.254", "100.64.0.1", "0.0.0.0", "224.0.0.1", "::1", "::", "fd00::1", "fe80::1", "::ffff:127.0.0.1", "::ffff:7f00:1", "::ffff:a9fe:a9fe"])("blocks %s", (ip) => {
    expect(isBlockedAddress(ip)).toBe(true);
  });
  it.each(["8.8.8.8", "172.32.0.1", "1.1.1.1", "2606:4700:4700::1111"])("allows %s", (ip) => {
    expect(isBlockedAddress(ip)).toBe(false);
  });
  it("blocks anything that isn't an IP", () => {
    expect(isBlockedAddress("example.com")).toBe(true);
  });
});

describe("checkExternalUrl", () => {
  it("accepts public https URLs and rewrites webcal", () => {
    expect("url" in checkExternalUrl("https://canvas.example.edu/api")).toBe(true);
    const r = checkExternalUrl("webcal://calendar.example.com/feed.ics");
    expect("url" in r && r.url.protocol).toBe("https:");
  });
  it.each([
    ["http://example.com", "https"],
    ["https://localhost/x", "Private"],
    ["https://127.0.0.1/x", "Private"],
    ["https://[::1]/x", "Private"],
    ["https://intranet/x", "Private"],
    ["https://moodle.corp/x", "Private"],
    ["https://user:pw@example.com", "credentials"],
    ["https://example.com:8443/", "port"],
    ["not a url", "valid"],
  ])("rejects %s", (url, msg) => {
    const r = checkExternalUrl(url);
    expect("error" in r && r.error).toContain(msg);
  });
});
