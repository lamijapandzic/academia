import { describe, expect, it } from "vitest";
import { poolConfig } from "./db";

const CA = "-----BEGIN CERTIFICATE-----\nMIIB\n-----END CERTIFICATE-----\n";

describe("poolConfig", () => {
  it("uses the connection string as is without a CA", () => {
    const c = poolConfig("postgres://u:p@h:6543/postgres?sslmode=require", null);
    expect(c.connectionString).toBe("postgres://u:p@h:6543/postgres?sslmode=require");
    expect(c.ssl).toBeUndefined();
  });

  it("verifies TLS against the given CA and drops URL ssl options that would override it", () => {
    const c = poolConfig("postgres://u:p@h:6543/postgres?sslmode=require&application_name=seher", CA);
    expect(c.connectionString).toBe("postgres://u:p@h:6543/postgres?application_name=seher");
    expect(c.ssl).toEqual({ ca: CA, rejectUnauthorized: true });
  });

  it("accepts a certificate pasted with escaped newlines", () => {
    const c = poolConfig("postgres://u:p@h/db", CA.replaceAll("\n", "\\n"));
    expect((c.ssl as { ca: string }).ca).toBe(CA);
  });
});
