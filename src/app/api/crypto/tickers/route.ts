import { NextResponse } from "next/server";
import { getTopTickers } from "@/lib/crypto-api";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

/** 主流币行情：GET，无需鉴权 */
export async function GET(request: Request) {
  try {
    const tickers = await getTopTickers(AbortSignal.any([request.signal, AbortSignal.timeout(30000)]));
    return NextResponse.json({ tickers });
  } catch {
    return NextResponse.json(
      { error: "公开行情暂不可用，请稍后重试或导入本地 OHLCV 继续研究" },
      { status: 500 }
    );
  }
}
