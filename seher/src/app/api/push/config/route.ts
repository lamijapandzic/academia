import { defaultDeps, getConfig } from "@/server/api";

export const dynamic = "force-dynamic";

export function GET() {
  return getConfig(defaultDeps());
}
