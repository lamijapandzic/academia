import { defaultDeps, register, unregister } from "@/server/api";

export const dynamic = "force-dynamic";

export function POST(req: Request) {
  return register(req, defaultDeps());
}

export function DELETE(req: Request) {
  return unregister(req, defaultDeps());
}
