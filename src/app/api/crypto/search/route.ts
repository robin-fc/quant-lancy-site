import { NextRequest, NextResponse } from "next/server";
import { searchSymbols } from "@/lib/crypto-api";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

/** 搜索交易对：GET ?q=keyword，无需鉴权 */
export async function GET(request: NextRequest) {
  try {
    const q = request.nextUrl.searchParams.get("q") || "";
    const symbols = await searchSymbols(q);
    return NextResponse.json({ symbols });
  } catch (e) {
    return NextResponse.json(
      { error: e instanceof Error ? e.message : "搜索交易对失败" },
      { status: 500 }
    );
  }
}
