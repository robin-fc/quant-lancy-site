import { NextRequest, NextResponse } from "next/server";
import { getCurrentUser, createServerClient } from "@/lib/supabase";
import { getKlines } from "@/lib/crypto-api";
import { generateSignal } from "@/lib/backtest-engine";
import type { Strategy } from "@/types";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

/** 生成实时信号：POST body { strategyId, symbol }，鉴权 */
export async function POST(request: NextRequest) {
  try {
    const user = await getCurrentUser(request);
    if (!user) {
      return NextResponse.json({ error: "未登录" }, { status: 401 });
    }

    const body = await request.json();
    const { strategyId, symbol } = body;

    if (!strategyId || !symbol) {
      return NextResponse.json({ error: "参数不完整" }, { status: 400 });
    }

    const serverClient = createServerClient();

    // 1. 查询策略
    const { data: strategyData, error: strategyError } = await serverClient
      .from("strategies")
      .select("*")
      .eq("id", strategyId)
      .single();

    if (strategyError || !strategyData) {
      return NextResponse.json({ error: "策略不存在" }, { status: 404 });
    }

    const strategy = strategyData as Strategy;
    // 权限：自己的或公开的
    if (strategy.user_id !== user.id && !strategy.is_public) {
      return NextResponse.json({ error: "无权使用该策略" }, { status: 403 });
    }

    // 2. 获取最近 100 根日 K 线
    const klines = await getKlines(symbol, "1d", 100);
    if (klines.length === 0) {
      return NextResponse.json({ error: "未获取到 K 线数据" }, { status: 400 });
    }

    // 3. 生成信号
    const signal = generateSignal(strategy, klines, symbol);
    signal.strategy_id = strategyId;

    // 4. 写入 signals 表
    const { data: inserted, error: insertError } = await serverClient
      .from("signals")
      .insert({
        symbol,
        strategy_id: strategyId,
        signal: signal.signal,
        price: signal.price,
        timestamp: signal.timestamp,
        reason: signal.reason,
        confidence: signal.confidence,
      } as any)
      .select()
      .single();

    if (insertError) {
      console.error("信号入库失败:", insertError.message);
    } else if (inserted) {
      signal.id = (inserted as any).id;
    }

    // 5. 返回信号
    return NextResponse.json({ signal });
  } catch (e) {
    return NextResponse.json(
      { error: e instanceof Error ? e.message : "生成信号失败" },
      { status: 500 }
    );
  }
}
