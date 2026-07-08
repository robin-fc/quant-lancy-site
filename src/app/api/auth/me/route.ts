import { NextRequest, NextResponse } from "next/server";
import { getCurrentUser, createServerClient } from "@/lib/supabase";
import type { Profile } from "@/types";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

/** 获取当前登录用户信息 */
export async function GET(request: NextRequest) {
  try {
    const authUser = await getCurrentUser(request);
    if (!authUser) {
      return NextResponse.json({ error: "未登录" }, { status: 401 });
    }

    let profile: Profile | null = null;
    try {
      const serverClient = createServerClient();
      const { data } = await serverClient
        .from("profiles")
        .select("*")
        .eq("id", authUser.id)
        .single();
      profile = data as Profile | null;
    } catch {
      // profiles 表可能尚无记录，使用 auth user 兜底
    }

    // 兜底：用 auth user 信息构造 profile
    const user: Profile = profile || {
      id: authUser.id,
      email: authUser.email || "",
      username:
        (authUser.user_metadata?.username as string) ||
        authUser.email?.split("@")[0] ||
        "",
      avatar_url: undefined,
      created_at: authUser.created_at || "",
    };

    return NextResponse.json({ user });
  } catch (e) {
    return NextResponse.json(
      { error: e instanceof Error ? e.message : "获取用户信息失败" },
      { status: 500 }
    );
  }
}
