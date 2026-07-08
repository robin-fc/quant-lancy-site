import { NextRequest, NextResponse } from "next/server";
import { createServerClient } from "@/lib/supabase";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

/** 获取信号列表：GET ?strategyId=&symbol=，按条件过滤 */
export async function GET(request: NextRequest) {
  try {
    const serverClient = createServerClient();
    const sp = request.nextUrl.searchParams;
    const strategyId = sp.get("strategyId");
    const symbol = sp.get("symbol");

    let query = serverClient.from("signals").select("*");

    if (strategyId) {
      query = query.eq("strategy_id", strategyId);
    }
    if (symbol) {
      query = query.eq("symbol", symbol.toUpperCase());
    }

    const { data, error } = await query.order("created_at", { ascending: false });

    if (error) {
      return NextResponse.json({ error: error.message }, { status: 500 });
    }

    return NextResponse.json({ signals: data || [] });
  } catch (e) {
    return NextResponse.json(
      { error: e instanceof Error ? e.message : "获取信号失败" },
      { status: 500 }
    );
  }
}
