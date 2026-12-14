import { NextRequest, NextResponse } from "next/server";
import { createServerClient } from "@/lib/supabase";
import { getKlines } from "@/lib/crypto-api";
import { generateSignal } from "@/lib/backtest-engine";
import { DEFAULT_CRYPTOS } from "@/types";
import type { Strategy } from "@/types";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

/** 健康检查：GET，返回 200 表示路由在线 */
export async function GET() {
  return NextResponse.json({ ok: true, message: "Scheduled refresh-signals endpoint" });
}

/** 定时刷新信号：POST，CRON_SECRET 鉴权，遍历公开策略 × DEFAULT_CRYPTOS 生成信号 */
export async function POST(request: NextRequest) {
  try {
    // CRON_SECRET 鉴权：检查 x-cron-secret 头或 Authorization Bearer
    const cronSecret = process.env.CRON_SECRET;
    if (!cronSecret) return NextResponse.json({ error: "定时任务未启用" }, { status: 503 });
    if (cronSecret) {
      const headerSecret = request.headers.get("x-cron-secret");
      const authHeader =
        request.headers.get("authorization") ||
        request.headers.get("Authorization") ||
        "";
      const bearerToken = authHeader.replace(/^Bearer\s+/i, "");
      if (headerSecret !== cronSecret && bearerToken !== cronSecret) {
        return NextResponse.json({ error: "未授权" }, { status: 401 });
      }
    }

    const serverClient = createServerClient();

    // 1. 查询所有公开策略
    const { data: strategies, error: stratError } = await serverClient
      .from("strategies")
      .select("*")
      .eq("is_public", true);

    if (stratError) {
      return NextResponse.json({ error: stratError.message }, { status: 500 });
    }

    const results: {
      strategy: string;
      symbol: string;
      signal: string;
    }[] = [];
    let successCount = 0;
    let failCount = 0;

    // 2. 遍历公开策略 × DEFAULT_CRYPTOS 生成信号
    for (const stratRow of strategies || []) {
      const strategy = stratRow as Strategy;
      for (const crypto of DEFAULT_CRYPTOS) {
        try {
          const klines = await getKlines(crypto.symbol, "1d", 100);
          if (klines.length === 0) {
            failCount++;
            continue;
          }

          const signal = generateSignal(strategy, klines, crypto.symbol);
          signal.strategy_id = strategy.id;

          const { error: insertError } = await serverClient
            .from("signals")
            .insert({
              symbol: crypto.symbol,
              strategy_id: strategy.id,
              signal: signal.signal,
              price: signal.price,
              timestamp: signal.timestamp,
              reason: signal.reason,
              confidence: signal.confidence,
            } as never);

          if (insertError) {
            failCount++;
          } else {
            successCount++;
            results.push({
              strategy: strategy.name,
              symbol: crypto.symbol,
              signal: signal.signal,
            });
          }
        } catch {
          failCount++;
        }
      }
    }

    return NextResponse.json({
      success: true,
      total: results.length,
      successCount,
      failCount,
      results,
    });
  } catch (e) {
    return NextResponse.json(
      { error: e instanceof Error ? e.message : "刷新信号失败" },
      { status: 500 }
    );
  }
}
