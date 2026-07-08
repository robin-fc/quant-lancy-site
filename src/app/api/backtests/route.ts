import { NextRequest, NextResponse } from "next/server";
import { getCurrentUser, createServerClient } from "@/lib/supabase";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

/** 获取回测历史：GET ?strategyId= 过滤，鉴权 */
export async function GET(request: NextRequest) {
  try {
    const user = await getCurrentUser(request);
    if (!user) {
      return NextResponse.json({ error: "未登录" }, { status: 401 });
    }

    const serverClient = createServerClient();
    const strategyId = request.nextUrl.searchParams.get("strategyId");

    let query = serverClient
      .from("backtests")
      .select("*")
      .eq("user_id", user.id);

    if (strategyId) {
      query = query.eq("strategy_id", strategyId);
    }

    const { data, error } = await query.order("created_at", { ascending: false });

    if (error) {
      return NextResponse.json({ error: error.message }, { status: 500 });
    }

    return NextResponse.json({ backtests: data || [] });
  } catch (e) {
    return NextResponse.json(
      { error: e instanceof Error ? e.message : "获取回测历史失败" },
      { status: 500 }
    );
  }
}
