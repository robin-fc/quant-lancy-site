"use client";

import Link from "next/link";
import { useRouter } from "next/navigation";
import { useEffect, useState } from "react";
import { useAuthStore } from "@/store/auth";
import { Button } from "@/components/ui/button";
import { Card, CardContent } from "@/components/ui/card";
import { FullLoading } from "@/components/ui/loading";
import {
  ArrowRight,
  BrainCircuit,
  CandlestickChart,
  FlaskConical,
  PenLine,
  Radio,
  ShieldCheck,
  Sparkles,
  TrendingUp,
  Wand2,
} from "lucide-react";

const FEATURES = [
  {
    icon: BrainCircuit,
    title: "AI 策略生成",
    desc: "用自然语言描述交易思路，AI 自动转化为可执行的结构化量化策略。",
  },
  {
    icon: FlaskConical,
    title: "策略回测",
    desc: "基于历史 K 线数据回测策略表现，全面评估收益、回撤与胜率。",
  },
  {
    icon: Radio,
    title: "实时信号",
    desc: "策略实时监控市场行情，自动生成买卖信号并推送提醒。",
  },
  {
    icon: CandlestickChart,
    title: "市场行情",
    desc: "覆盖主流加密货币实时行情，掌握市场动态与交易机会。",
  },
];

const STEPS = [
  {
    icon: PenLine,
    step: "01",
    title: "描述策略",
    desc: "用自然语言输入你的交易逻辑与风控规则。",
  },
  {
    icon: Wand2,
    step: "02",
    title: "AI 生成",
    desc: "AI 解析意图，自动生成结构化策略并给出解释。",
  },
  {
    icon: FlaskConical,
    step: "03",
    title: "回测验证",
    desc: "对策略进行历史回测，验证收益与风险指标。",
  },
];

export default function HomePage() {
  const router = useRouter();
  const { user, token } = useAuthStore();
  const [checked, setChecked] = useState(false);

  useEffect(() => {
    if (user || token) {
      router.replace("/dashboard");
    } else {
      setChecked(true);
    }
  }, [user, token, router]);

  if (!checked) return <FullLoading text="加载中..." />;

  return (
    <div>
      {/* Hero */}
      <section className="relative overflow-hidden">
        <div className="absolute inset-0 grid-bg opacity-60" />
        <div className="absolute inset-0 bg-gradient-to-b from-transparent via-background/80 to-background" />
        <div className="relative mx-auto max-w-7xl px-4 py-24 sm:py-32">
          <div className="mx-auto max-w-3xl text-center">
            <div className="mb-6 inline-flex items-center gap-2 rounded-full border border-border bg-card px-4 py-1.5 text-sm text-muted-foreground">
              <Sparkles className="h-4 w-4 text-primary" />
              AI 自然语言量化策略引擎
            </div>
            <h1 className="text-4xl font-bold tracking-tight sm:text-6xl">
              <span className="gradient-text">AI 驱动的</span>
              <br />
              加密货币量化策略平台
            </h1>
            <p className="mt-6 text-lg text-muted-foreground">
              用自然语言描述交易思路，AI 自动生成量化策略，一键回测验证，实时捕捉买卖信号。
            </p>
            <div className="mt-10 flex flex-col items-center justify-center gap-4 sm:flex-row">
              <Link href="/register">
                <Button size="lg" className="w-full sm:w-auto">
                  开始使用
                  <ArrowRight className="h-4 w-4" />
                </Button>
              </Link>
              <Link href="/markets">
                <Button size="lg" variant="outline" className="w-full sm:w-auto">
                  了解更多
                </Button>
              </Link>
            </div>
            <div className="mt-12 flex flex-wrap items-center justify-center gap-x-8 gap-y-3 text-sm text-muted-foreground">
              <span className="inline-flex items-center gap-1.5">
                <TrendingUp className="h-4 w-4 text-primary" /> 实时行情数据
              </span>
              <span className="inline-flex items-center gap-1.5">
                <ShieldCheck className="h-4 w-4 text-primary" /> 本地回测引擎
              </span>
              <span className="inline-flex items-center gap-1.5">
                <Sparkles className="h-4 w-4 text-primary" /> AI 策略生成
              </span>
            </div>
          </div>
        </div>
      </section>

      {/* Features */}
      <section className="mx-auto max-w-7xl px-4 py-20">
        <div className="mb-12 text-center">
          <h2 className="text-3xl font-bold">核心功能</h2>
          <p className="mt-3 text-muted-foreground">从策略构思到实盘信号的一站式量化平台</p>
        </div>
        <div className="grid gap-6 sm:grid-cols-2 lg:grid-cols-4">
          {FEATURES.map((f) => {
            const Icon = f.icon;
            return (
              <Card key={f.title} className="transition-colors hover:border-primary/40">
                <CardContent className="p-6">
                  <div className="mb-4 inline-flex rounded-lg bg-primary/10 p-3">
                    <Icon className="h-6 w-6 text-primary" />
                  </div>
                  <h3 className="mb-2 text-lg font-semibold">{f.title}</h3>
                  <p className="text-sm text-muted-foreground">{f.desc}</p>
                </CardContent>
              </Card>
            );
          })}
        </div>
      </section>

      {/* Workflow */}
      <section className="border-t border-border bg-card/30">
        <div className="mx-auto max-w-7xl px-4 py-20">
          <div className="mb-12 text-center">
            <h2 className="text-3xl font-bold">工作流程</h2>
            <p className="mt-3 text-muted-foreground">三步开启你的量化交易之旅</p>
          </div>
          <div className="grid gap-8 md:grid-cols-3">
            {STEPS.map((s, i) => {
              const Icon = s.icon;
              return (
                <div key={s.step} className="relative">
                  {i < STEPS.length - 1 && (
                    <div className="absolute left-[calc(100%-1.5rem)] top-10 hidden h-px w-12 bg-border md:block" />
                  )}
                  <div className="flex flex-col items-center text-center">
                    <div className="mb-4 inline-flex h-20 w-20 items-center justify-center rounded-full border border-border bg-background">
                      <Icon className="h-8 w-8 text-primary" />
                    </div>
                    <span className="mb-2 text-sm font-medium text-primary">{s.step}</span>
                    <h3 className="mb-2 text-xl font-semibold">{s.title}</h3>
                    <p className="text-sm text-muted-foreground">{s.desc}</p>
                  </div>
                </div>
              );
            })}
          </div>
        </div>
      </section>

      {/* CTA */}
      <section className="mx-auto max-w-7xl px-4 py-20">
        <Card className="overflow-hidden border-primary/30">
          <CardContent className="relative p-10 text-center sm:p-16">
            <div className="absolute inset-0 grid-bg opacity-40" />
            <div className="relative">
              <h2 className="text-3xl font-bold">立即开始你的量化之旅</h2>
              <p className="mx-auto mt-3 max-w-xl text-muted-foreground">
                注册账号，用 AI 生成你的第一个量化策略，体验数据驱动的交易决策。
              </p>
              <div className="mt-8 flex flex-col items-center justify-center gap-4 sm:flex-row">
                <Link href="/register">
                  <Button size="lg">
                    免费注册
                    <ArrowRight className="h-4 w-4" />
                  </Button>
                </Link>
                <Link href="/login">
                  <Button size="lg" variant="outline">
                    登录账号
                  </Button>
                </Link>
              </div>
            </div>
          </CardContent>
        </Card>
      </section>
    </div>
  );
}
