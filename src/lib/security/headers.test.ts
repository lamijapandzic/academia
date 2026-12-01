import { describe, expect, it } from "vitest";
import { contentSecurityPolicy, securityHeaders } from "./headers";

describe("contentSecurityPolicy", () => {
  it("allows only this origin and the Supabase project to be contacted", () => {
    const csp = contentSecurityPolicy({ supabaseUrl: "https://abc.supabase.co", dev: false });
    expect(csp).toContain("connect-src 'self' blob: data: https://abc.supabase.co wss://abc.supabase.co");
    expect(csp).toContain("object-src 'none'");
    expect(csp).toContain("frame-ancestors 'none'");
    expect(csp).toContain("upgrade-insecure-requests");
    expect(csp).not.toContain("unsafe-eval");
  });
  it("adds eval and websockets only in development", () => {
    const csp = contentSecurityPolicy({ supabaseUrl: "", dev: true });
    expect(csp).toContain("'unsafe-eval'");
    expect(csp).toContain("connect-src 'self' blob: data: ws:");
    expect(csp).not.toContain("upgrade-insecure-requests");
  });
  it("ignores an invalid Supabase URL", () => {
    expect(contentSecurityPolicy({ supabaseUrl: "not a url", dev: false })).toContain("connect-src 'self' blob: data:;");
  });
});

describe("securityHeaders", () => {
  it("permits the microphone for this origin only", () => {
    const pp = securityHeaders({ supabaseUrl: "", dev: false }).find((h) => h.key === "Permissions-Policy")!.value;
    expect(pp).toContain("microphone=(self)");
    expect(pp).toContain("camera=()");
  });
});
