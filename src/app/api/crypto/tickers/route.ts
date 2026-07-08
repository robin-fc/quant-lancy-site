import { NextResponse } from "next/server";
import { getTopTickers } from "@/lib/crypto-api";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

/** 主流币行情：GET，无需鉴权 */
export async function GET() {
  try {
    const tickers = await getTopTickers();
    return NextResponse.json({ tickers });
  } catch (e) {
    return NextResponse.json(
      { error: e instanceof Error ? e.message : "获取行情失败" },
      { status: 500 }
    );
  }
}
