import { NextRequest, NextResponse } from "next/server";
import { getCurrentUser, createServerClient } from "@/lib/supabase";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

/** 获取自选列表：GET，鉴权 */
export async function GET(request: NextRequest) {
  try {
    const user = await getCurrentUser(request);
    if (!user) {
      return NextResponse.json({ error: "未登录" }, { status: 401 });
    }

    const serverClient = createServerClient();
    const { data, error } = await serverClient
      .from("watchlist")
      .select("*")
      .eq("user_id", user.id)
      .order("created_at", { ascending: false });

    if (error) {
      return NextResponse.json({ error: error.message }, { status: 500 });
    }

    return NextResponse.json({ watchlist: data || [] });
  } catch (e) {
    return NextResponse.json(
      { error: e instanceof Error ? e.message : "获取自选列表失败" },
      { status: 500 }
    );
  }
}

/** 添加自选：POST body { symbol }，upsert，鉴权 */
export async function POST(request: NextRequest) {
  try {
    const user = await getCurrentUser(request);
    if (!user) {
      return NextResponse.json({ error: "未登录" }, { status: 401 });
    }

    const body = await request.json();
    const { symbol } = body;
    if (!symbol) {
      return NextResponse.json({ error: "缺少 symbol 参数" }, { status: 400 });
    }

    const serverClient = createServerClient();
    const { data, error } = await serverClient
      .from("watchlist")
      .upsert({
        user_id: user.id,
        symbol: symbol.toUpperCase(),
      } as any)
      .select()
      .single();

    if (error) {
      return NextResponse.json({ error: error.message }, { status: 500 });
    }

    return NextResponse.json({ item: data });
  } catch (e) {
    return NextResponse.json(
      { error: e instanceof Error ? e.message : "添加自选失败" },
      { status: 500 }
    );
  }
}
