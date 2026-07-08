import { NextRequest, NextResponse } from "next/server";
import { getCurrentUser } from "@/lib/supabase";
import { generateStrategy } from "@/lib/ai-service";
import type { GenerateStrategyRequest, GenerateStrategyResponse } from "@/types";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

/** AI 生成策略：POST body { prompt, symbol? } */
export async function POST(request: NextRequest) {
  try {
    const user = await getCurrentUser(request);
    if (!user) {
      return NextResponse.json({ error: "未登录" }, { status: 401 });
    }

    const body = (await request.json()) as GenerateStrategyRequest;
    if (!body.prompt || !body.prompt.trim()) {
      return NextResponse.json({ error: "请输入策略描述" }, { status: 400 });
    }

    const result: GenerateStrategyResponse = await generateStrategy({
      prompt: body.prompt,
      symbol: body.symbol,
    });

    return NextResponse.json(result);
  } catch (e) {
    return NextResponse.json(
      { error: e instanceof Error ? e.message : "策略生成失败" },
      { status: 500 }
    );
  }
}
