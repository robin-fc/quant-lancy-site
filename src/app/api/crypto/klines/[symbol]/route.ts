import { NextRequest, NextResponse } from "next/server";
import { getKlines, getKlinesRange } from "@/lib/crypto-api";
import { INTERVALS, validateKlines } from "@/lib/research";
import type { KlineInterval } from "@/types";
export const runtime = "nodejs";
export const dynamic = "force-dynamic";
export async function GET(request: NextRequest, { params }: { params: Promise<{ symbol: string }> }) {
  const { symbol } = await params;
  const sp = request.nextUrl.searchParams;
  const interval = (sp.get("interval") || "1d") as KlineInterval;
  const limit = Number(sp.get("limit") || "200");
  const start = sp.get("startTime"), end = sp.get("endTime");
  if (!/^[A-Z0-9]{5,20}$/.test(symbol) || !(interval in INTERVALS) || !Number.isInteger(limit) || limit < 3 || limit > 1000) return NextResponse.json({ error: "交易对、周期或数量无效（3–1000）" }, { status: 400 });
  if ((start === null) !== (end === null) || (start !== null && end !== null && (!/^\d+$/.test(start) || !/^\d+$/.test(end) || Number(start) >= Number(end) || (Number(end) - Number(start)) / INTERVALS[interval] > 20000 || !Number.isSafeInteger(Number(start)) || !Number.isSafeInteger(Number(end))))) return NextResponse.json({ error: "请提供有效 UTC 毫秒范围，最多 20000 根 K 线" }, { status: 400 });
  try {
    const signal = AbortSignal.any([request.signal, AbortSignal.timeout(55000)]);
    const bars = start !== null && end !== null ? await getKlinesRange(symbol, interval, Number(start), Number(end), signal) : await getKlines(symbol, interval, limit, undefined, undefined, signal);
    const closed = bars.filter(k => k.closeTime < Date.now());
    validateKlines(closed, interval);
    return NextResponse.json({ klines: closed, source: "Binance", timezone: "UTC", closedOnly: true });
  } catch {
    return NextResponse.json({ error: "Binance 历史行情暂不可用或数据不完整，请稍后重试或导入本地 OHLCV。" }, { status: 502 });
  }
}
