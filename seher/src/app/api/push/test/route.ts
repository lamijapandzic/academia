import { defaultDeps, sendTest } from "@/server/api";

export const dynamic = "force-dynamic";

export function POST(req: Request) {
  return sendTest(req, defaultDeps());
}
