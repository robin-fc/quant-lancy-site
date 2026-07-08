import { NextRequest, NextResponse } from "next/server";
import { getCurrentUser, createServerClient } from "@/lib/supabase";
import type { Strategy } from "@/types";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

/** 获取策略列表：自己的 + 公开的 */
export async function GET(request: NextRequest) {
  try {
    const user = await getCurrentUser(request);
    if (!user) {
      return NextResponse.json({ error: "未登录" }, { status: 401 });
    }

    const serverClient = createServerClient();
    const { data, error } = await serverClient
      .from("strategies")
      .select("*")
      .or(`user_id.eq.${user.id},is_public.eq.true`)
      .order("created_at", { ascending: false });

    if (error) {
      return NextResponse.json({ error: error.message }, { status: 500 });
    }

    return NextResponse.json({ strategies: (data as Strategy[]) || [] });
  } catch (e) {
    return NextResponse.json(
      { error: e instanceof Error ? e.message : "获取策略失败" },
      { status: 500 }
    );
  }
}

/** 新建策略：body 为策略字段，user_id 取当前用户 */
export async function POST(request: NextRequest) {
  try {
    const user = await getCurrentUser(request);
    if (!user) {
      return NextResponse.json({ error: "未登录" }, { status: 401 });
    }

    const body = await request.json();
    if (!body || !body.name) {
      return NextResponse.json({ error: "策略名称不能为空" }, { status: 400 });
    }

    const serverClient = createServerClient();
    const { data, error } = await serverClient
      .from("strategies")
      .insert({ ...body, user_id: user.id } as any)
      .select()
      .single();

    if (error) {
      return NextResponse.json({ error: error.message }, { status: 500 });
    }

    return NextResponse.json({ strategy: data as Strategy });
  } catch (e) {
    return NextResponse.json(
      { error: e instanceof Error ? e.message : "创建策略失败" },
      { status: 500 }
    );
  }
}
