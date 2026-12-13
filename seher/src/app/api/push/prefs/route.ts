import { defaultDeps, savePrefs } from "@/server/api";

export const dynamic = "force-dynamic";

export function PUT(req: Request) {
  return savePrefs(req, defaultDeps());
}
