import { contentStatus } from "@/server/admin-api";
import { defaultDeps } from "@/server/api";

export const dynamic = "force-dynamic";

export function GET() {
  return contentStatus(defaultDeps());
}
