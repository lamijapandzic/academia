import { defaultDeps } from "@/server/api";
import { vakat } from "@/server/vakat-api";

export const dynamic = "force-dynamic";

export function GET(req: Request) {
  return vakat(req, defaultDeps());
}
