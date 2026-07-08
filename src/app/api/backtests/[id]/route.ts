import { NextRequest, NextResponse } from "next/server";
import { getCurrentUser, createServerClient } from "@/lib/supabase";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

/** 获取单条回测记录：GET params.id，鉴权 */
export async function GET(
  request: NextRequest,
  { params }: { params: Promise<{ id: string }> }
) {
  try {
    const user = await getCurrentUser(request);
    if (!user) {
      return NextResponse.json({ error: "未登录" }, { status: 401 });
    }

    const { id } = await params;
    const serverClient = createServerClient();
    const { data, error } = await serverClient
      .from("backtests")
      .select("*")
      .eq("id", id)
      .single();

    if (error || !data) {
      return NextResponse.json({ error: "回测记录不存在" }, { status: 404 });
    }

    // 权限校验：仅本人可查看
    if ((data as any).user_id !== user.id) {
      return NextResponse.json({ error: "无权访问该回测记录" }, { status: 403 });
    }

    return NextResponse.json({ backtest: data });
  } catch (e) {
    return NextResponse.json(
      { error: e instanceof Error ? e.message : "获取回测记录失败" },
      { status: 500 }
    );
  }
}
