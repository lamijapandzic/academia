import { NextResponse, type NextRequest } from "next/server";
import { getSupabaseAdminClient, getSupabaseServerClient } from "@/lib/supabase/server";
import { isSupabaseConfigured } from "@/lib/config";
import { clientIp, createLimiter, isCrossOrigin } from "@/lib/security/rate-limit";

const limiter = createLimiter({ windowMs: 60 * 60_000, max: 5 });

/**
 * Permanently deletes the signed-in user's account.
 * 1. Verifies the session server-side (never trusts a client-supplied id).
 * 2. Removes their private storage objects (avatars, and documents and
 *    recordings stored as `<user>/<document>/<file>`).
 * 3. Deletes the auth user; every owned row cascades via foreign keys.
 */
export async function DELETE(request: NextRequest) {
  if (!isSupabaseConfigured) return NextResponse.json({ error: "Accounts are not configured" }, { status: 501 });
  if (request.headers.get("x-academia-confirm") !== "delete-account") {
    return NextResponse.json({ error: "Missing confirmation" }, { status: 400 });
  }
  if (isCrossOrigin(request.headers, request.nextUrl.origin)) return NextResponse.json({ error: "Cross-origin request rejected" }, { status: 403 });
  if (!limiter.check(clientIp(request.headers)).ok) return NextResponse.json({ error: "Too many attempts. Try again later." }, { status: 429 });

  const supabase = await getSupabaseServerClient();
  const { data, error } = await supabase.auth.getUser();
  if (error || !data.user) return NextResponse.json({ error: "Not signed in" }, { status: 401 });
  const userId = data.user.id;

  const admin = getSupabaseAdminClient();
  if (!admin) {
    return NextResponse.json(
      { error: "Account deletion is not configured on this server (SUPABASE_SERVICE_ROLE_KEY is missing). Contact support." },
      { status: 501 },
    );
  }

  await removeUserFiles(admin, userId);

  const { error: deleteError } = await admin.auth.admin.deleteUser(userId);
  if (deleteError) return NextResponse.json({ error: "The account could not be deleted. Please try again." }, { status: 500 });

  await supabase.auth.signOut();
  return NextResponse.json({ ok: true });
}

type Admin = NonNullable<ReturnType<typeof getSupabaseAdminClient>>;

/** Storage objects don't cascade with the user row, so delete them explicitly (two levels deep). */
async function removeUserFiles(admin: Admin, userId: string) {
  const { data: avatars } = await admin.storage.from("avatars").list(userId, { limit: 1000 });
  if (avatars?.length) await admin.storage.from("avatars").remove(avatars.map((f) => `${userId}/${f.name}`));

  const docs = admin.storage.from("documents");
  for (let round = 0; round < 50; round++) {
    const { data: folders } = await docs.list(userId, { limit: 100 });
    if (!folders?.length) break;
    const paths: string[] = [];
    for (const folder of folders) {
      if (folder.id) {
        paths.push(`${userId}/${folder.name}`);
        continue;
      }
      const { data: files } = await docs.list(`${userId}/${folder.name}`, { limit: 1000 });
      paths.push(...(files ?? []).map((f) => `${userId}/${folder.name}/${f.name}`));
    }
    if (!paths.length) break;
    await docs.remove(paths);
  }
}
