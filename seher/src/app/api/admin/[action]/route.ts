import { adminRoute } from "@/server/admin-api";
import { defaultDeps } from "@/server/api";

export const dynamic = "force-dynamic";

type Ctx = { params: Promise<{ action: string }> };

export async function GET(req: Request, ctx: Ctx) {
  return adminRoute("GET", (await ctx.params).action, req, defaultDeps());
}

export async function POST(req: Request, ctx: Ctx) {
  return adminRoute("POST", (await ctx.params).action, req, defaultDeps());
}
