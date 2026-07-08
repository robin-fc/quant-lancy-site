import { NextResponse } from "next/server";
import { getTicker } from "@/lib/crypto-api";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

/** 单个交易对 24h 行情：GET，无需鉴权 */
export async function GET(
  _request: Request,
  { params }: { params: Promise<{ symbol: string }> }
) {
  try {
    const { symbol } = await params;
    if (!symbol) {
      return NextResponse.json({ error: "缺少 symbol 参数" }, { status: 400 });
    }
    const ticker = await getTicker(symbol);
    return NextResponse.json({ ticker });
  } catch (e) {
    return NextResponse.json(
      { error: e instanceof Error ? e.message : "获取行情失败" },
      { status: 404 }
    );
  }
}
