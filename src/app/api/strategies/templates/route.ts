import { NextResponse } from "next/server";
import { getTemplateStrategies } from "@/lib/ai-service";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

/** 获取策略模板列表 */
export async function GET() {
  try {
    const templates = getTemplateStrategies();
    return NextResponse.json({ templates });
  } catch (e) {
    return NextResponse.json(
      { error: e instanceof Error ? e.message : "获取模板失败" },
      { status: 500 }
    );
  }
}
