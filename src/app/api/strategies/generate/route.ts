import { NextResponse } from "next/server";
export async function POST() { return NextResponse.json({ error: "模型解析已迁移至研究工作台，请自行配置服务商、Base URL、模型与 API Key。服务端不使用默认私有密钥。" }, { status: 410 }); }
