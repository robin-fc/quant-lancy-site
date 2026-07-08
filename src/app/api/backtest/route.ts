import { NextRequest, NextResponse } from "next/server";
import { getCurrentUser, createServerClient } from "@/lib/supabase";
import { getKlinesRange } from "@/lib/crypto-api";
import { runBacktest } from "@/lib/backtest-engine";
import type {
  BacktestConfig,
  BacktestResult,
  KlineInterval,
  Strategy,
} from "@/types";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

/** 运行回测：POST body { strategyId, symbol, interval, startTime, endTime, initialCapital, feeRate } */
export async function POST(request: NextRequest) {
  try {
    const user = await getCurrentUser(request);
    if (!user) {
      return NextResponse.json({ error: "未登录" }, { status: 401 });
    }

    const body = await request.json();
    const {
      strategyId,
      symbol,
      interval,
      startTime,
      endTime,
      initialCapital,
      feeRate,
    } = body;

    if (!strategyId || !symbol || !interval || !startTime || !endTime) {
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
    // 权限：自己的或公开的才可回测
    if (strategy.user_id !== user.id && !strategy.is_public) {
      return NextResponse.json({ error: "无权使用该策略" }, { status: 403 });
    }

    // 2. 获取 K 线
    const klines = await getKlinesRange(
      symbol,
      interval as KlineInterval,
      Number(startTime),
      Number(endTime)
    );
    if (klines.length === 0) {
      return NextResponse.json({ error: "未获取到 K 线数据" }, { status: 400 });
    }

    // 3. 运行回测
    const config: BacktestConfig = {
      strategyId,
      symbol,
      interval,
      startTime: Number(startTime),
      endTime: Number(endTime),
      initialCapital: Number(initialCapital) || 10000,
      feeRate: Number(feeRate) || 0.001,
    };

    const result: BacktestResult = runBacktest(strategy, klines, config);

    // 4. 写入 backtests 表
    const { error: insertError } = await serverClient.from("backtests").insert({
      user_id: user.id,
      strategy_id: strategyId,
      symbol,
      interval,
      start_time: config.startTime,
      end_time: config.endTime,
      initial_capital: config.initialCapital,
      fee_rate: config.feeRate,
      result: result as any,
      metrics: result.metrics as any,
    } as any);

    if (insertError) {
      // 入库失败不影响返回结果
      console.error("回测入库失败:", insertError.message);
    }

    // 5. 返回结果
    return NextResponse.json({ result });
  } catch (e) {
    return NextResponse.json(
      { error: e instanceof Error ? e.message : "回测失败" },
      { status: 500 }
    );
  }
}
