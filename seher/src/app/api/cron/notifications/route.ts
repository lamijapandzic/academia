import { cron, defaultDeps } from "@/server/api";

export const dynamic = "force-dynamic";
export const maxDuration = 60;

// GET for platform cron (e.g. Vercel Cron), POST for pg_cron + pg_net or any scheduler.
export function GET(req: Request) {
  return cron(req, defaultDeps());
}

export function POST(req: Request) {
  return cron(req, defaultDeps());
}
