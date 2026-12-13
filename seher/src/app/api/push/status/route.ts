import { defaultDeps, status } from "@/server/api";

export const dynamic = "force-dynamic";

export function GET(req: Request) {
  return status(req, defaultDeps());
}
