import { NextRequest, NextResponse } from "next/server";
import { getKlines, getKlinesRange } from "@/lib/crypto-api";
import type { KlineInterval } from "@/types";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

/** K 线数据：GET ?interval=&limit=&startTime=&endTime=，无需鉴权 */
export async function GET(
  request: NextRequest,
  { params }: { params: Promise<{ symbol: string }> }
) {
  try {
    const { symbol } = await params;
    if (!symbol) {
      return NextResponse.json({ error: "缺少 symbol 参数" }, { status: 400 });
    }

    const sp = request.nextUrl.searchParams;
    const interval = (sp.get("interval") || "1d") as KlineInterval;
    const limit = parseInt(sp.get("limit") || "200", 10);
    const startTimeStr = sp.get("startTime");
    const endTimeStr = sp.get("endTime");

    let klines;
    if (startTimeStr && endTimeStr) {
      klines = await getKlinesRange(
        symbol,
        interval,
        parseInt(startTimeStr, 10),
        parseInt(endTimeStr, 10)
      );
    } else {
      klines = await getKlines(symbol, interval, limit);
    }

    return NextResponse.json({ klines });
  } catch (e) {
    return NextResponse.json(
      { error: e instanceof Error ? e.message : "获取K线失败" },
      { status: 500 }
    );
  }
}
