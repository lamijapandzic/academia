import { NextResponse, type NextRequest } from "next/server";
import { getSupabaseAdminClient, getSupabaseServerClient } from "@/lib/supabase/server";
import { isSupabaseConfigured } from "@/lib/config";

/**
 * Permanently deletes the signed-in user's account.
 * 1. Verifies the session server-side (never trusts a client-supplied id).
 * 2. Removes their private storage objects.
 * 3. Deletes the auth user; every owned row cascades via foreign keys.
 */
export async function DELETE(request: NextRequest) {
  if (!isSupabaseConfigured) return NextResponse.json({ error: "Accounts are not configured" }, { status: 501 });
  if (request.headers.get("x-academia-confirm") !== "delete-account") {
    return NextResponse.json({ error: "Missing confirmation" }, { status: 400 });
  }
  const origin = request.headers.get("origin");
  if (origin && origin !== request.nextUrl.origin) return NextResponse.json({ error: "Cross-origin request rejected" }, { status: 403 });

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

  const { data: files } = await admin.storage.from("avatars").list(userId, { limit: 1000 });
  if (files?.length) await admin.storage.from("avatars").remove(files.map((f) => `${userId}/${f.name}`));

  const { error: deleteError } = await admin.auth.admin.deleteUser(userId);
  if (deleteError) return NextResponse.json({ error: "The account could not be deleted. Please try again." }, { status: 500 });

  await supabase.auth.signOut();
  return NextResponse.json({ ok: true });
}
