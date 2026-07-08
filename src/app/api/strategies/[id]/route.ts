import { NextRequest, NextResponse } from "next/server";
import { getCurrentUser, createServerClient } from "@/lib/supabase";
import type { Strategy } from "@/types";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

/** 获取单个策略 */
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
      .from("strategies")
      .select("*")
      .eq("id", id)
      .single();

    if (error || !data) {
      return NextResponse.json({ error: "策略不存在" }, { status: 404 });
    }

    const strategy = data as Strategy;
    // 权限：自己的或公开的才可访问
    if (strategy.user_id !== user.id && !strategy.is_public) {
      return NextResponse.json({ error: "无权访问该策略" }, { status: 403 });
    }

    return NextResponse.json({ strategy });
  } catch (e) {
    return NextResponse.json(
      { error: e instanceof Error ? e.message : "获取策略失败" },
      { status: 500 }
    );
  }
}

/** 更新策略（仅限本人） */
export async function PUT(
  request: NextRequest,
  { params }: { params: Promise<{ id: string }> }
) {
  try {
    const user = await getCurrentUser(request);
    if (!user) {
      return NextResponse.json({ error: "未登录" }, { status: 401 });
    }

    const { id } = await params;
    const body = await request.json();
    const serverClient = createServerClient();

    // 先校验归属权
    const { data: existing } = await serverClient
      .from("strategies")
      .select("user_id")
      .eq("id", id)
      .single();

    if (!existing) {
      return NextResponse.json({ error: "策略不存在" }, { status: 404 });
    }
    if ((existing as any).user_id !== user.id) {
      return NextResponse.json({ error: "无权修改该策略" }, { status: 403 });
    }

    const { data, error } = await serverClient
      .from("strategies")
      .update({ ...body, updated_at: new Date().toISOString() } as never)
      .eq("id", id)
      .select()
      .single();

    if (error) {
      return NextResponse.json({ error: error.message }, { status: 500 });
    }

    return NextResponse.json({ strategy: data as Strategy });
  } catch (e) {
    return NextResponse.json(
      { error: e instanceof Error ? e.message : "更新策略失败" },
      { status: 500 }
    );
  }
}

/** 删除策略（仅限本人） */
export async function DELETE(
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

    // 先校验归属权
    const { data: existing } = await serverClient
      .from("strategies")
      .select("user_id")
      .eq("id", id)
      .single();

    if (!existing) {
      return NextResponse.json({ error: "策略不存在" }, { status: 404 });
    }
    if ((existing as any).user_id !== user.id) {
      return NextResponse.json({ error: "无权删除该策略" }, { status: 403 });
    }

    const { error } = await serverClient.from("strategies").delete().eq("id", id);
    if (error) {
      return NextResponse.json({ error: error.message }, { status: 500 });
    }

    return NextResponse.json({ success: true });
  } catch (e) {
    return NextResponse.json(
      { error: e instanceof Error ? e.message : "删除策略失败" },
      { status: 500 }
    );
  }
}
