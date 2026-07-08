import { NextRequest, NextResponse } from "next/server";
import { getCurrentUser, createServerClient } from "@/lib/supabase";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

/** 删除自选：DELETE params.symbol，鉴权 */
export async function DELETE(
  request: NextRequest,
  { params }: { params: Promise<{ symbol: string }> }
) {
  try {
    const user = await getCurrentUser(request);
    if (!user) {
      return NextResponse.json({ error: "未登录" }, { status: 401 });
    }

    const { symbol } = await params;
    if (!symbol) {
      return NextResponse.json({ error: "缺少 symbol 参数" }, { status: 400 });
    }

    const serverClient = createServerClient();
    const { error } = await serverClient
      .from("watchlist")
      .delete()
      .eq("user_id", user.id)
      .eq("symbol", symbol.toUpperCase());

    if (error) {
      return NextResponse.json({ error: error.message }, { status: 500 });
    }

    return NextResponse.json({ success: true });
  } catch (e) {
    return NextResponse.json(
      { error: e instanceof Error ? e.message : "删除自选失败" },
      { status: 500 }
    );
  }
}
