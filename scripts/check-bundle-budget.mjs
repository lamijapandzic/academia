#!/usr/bin/env node
// Performance budget: gzipped JavaScript that each prerendered page loads
// initially (the <script src> chunks in its HTML). Run after `npm run build`.
// Budgets are in docs/PERFORMANCE.md; raise them only with a reason.
import { readFileSync, readdirSync, existsSync, statSync } from "node:fs";
import path from "node:path";
import { gzipSync } from "node:zlib";

const ROOT = path.resolve(import.meta.dirname, "..");
const APP = path.join(ROOT, ".next", "server", "app");
const STATIC = path.join(ROOT, ".next");
const BUDGET_KB = {
  default: 500, // workspace pages: shell, data layer (Supabase + Zod), TanStack Query, Radix
  "/": 300,
  "/privacy": 250,
  "/login": 400,
  "/signup": 400,
  "/forgot-password": 400,
  "/reset-password": 400,
  "/verify-email": 400,
  "/overview": 520,
  "/courses/[courseId]": 560,
  "/analytics": 600, // charts
  "/notes/[noteId]": 720, // rich-text editor with maths
};
const TOTAL_BUDGET_KB = 1600;

if (!existsSync(APP)) {
  console.error("No build found. Run `npm run build` first.");
  process.exit(1);
}

const gzCache = new Map();
const gz = (rel) => {
  if (!gzCache.has(rel)) {
    const file = path.join(STATIC, rel.replace(/^\/_next\//, ""));
    gzCache.set(rel, existsSync(file) ? gzipSync(readFileSync(file)).length : 0);
  }
  return gzCache.get(rel);
};

const pages = [];
const walk = (dir) => {
  for (const f of readdirSync(dir)) {
    const p = path.join(dir, f);
    if (statSync(p).isDirectory()) walk(p);
    else if (f.endsWith(".html") && !f.startsWith("_")) pages.push(p);
  }
};
walk(APP);

let failed = false;
const rows = [];
for (const file of pages) {
  const route = "/" + path.relative(APP, file).replace(/\.html$/, "").replace(/(^|\/)index$/, "").replace(/\\/g, "/");
  const html = readFileSync(file, "utf8");
  const scripts = [...new Set([...html.matchAll(/<script[^>]+src="(\/_next\/static\/[^"]+\.js)"/g)].map((m) => m[1]))];
  const kb = scripts.reduce((s, src) => s + gz(src), 0) / 1024;
  const budget = BUDGET_KB[route] ?? BUDGET_KB.default;
  const over = kb > budget;
  failed ||= over;
  rows.push({ route, kb: Math.round(kb), budget, status: over ? "OVER" : "ok" });
}
rows.sort((a, b) => b.kb - a.kb);
console.table(rows.slice(0, 15));

let total = 0;
const chunks = path.join(STATIC, "static", "chunks");
for (const f of readdirSync(chunks, { recursive: true })) {
  const p = path.join(chunks, f);
  if (f.endsWith(".js") && statSync(p).isFile()) total += gzipSync(readFileSync(p)).length;
}
const totalKb = Math.round(total / 1024);
console.log(`All client chunks: ${totalKb} KB gzipped (budget ${TOTAL_BUDGET_KB} KB). Heavy editors, PDF and charts load on demand.`);
if (totalKb > TOTAL_BUDGET_KB) failed = true;

if (failed) {
  console.error("Performance budget exceeded.");
  process.exit(1);
}
console.log(`All ${rows.length} prerendered pages are within budget.`);
