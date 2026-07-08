"use client";

import Link from "next/link";
import { useRouter } from "next/navigation";
import { useEffect, useState } from "react";
import { useAuthStore } from "@/store/auth";
import { authFetch } from "@/lib/api";
import { Button } from "@/components/ui/button";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { Badge } from "@/components/ui/badge";
import { FullLoading } from "@/components/ui/loading";
import { formatPrice, timeAgo } from "@/lib/utils";
import { SIGNAL_META } from "@/types";
import type { Strategy, Signal, SignalType } from "@/types";
import {
  ArrowRight,
  BrainCircuit,
  FlaskConical,
  Play,
  Plus,
  Radio,
} from "lucide-react";

/** 回测列表项（仅需计数与展示） */
interface BacktestListItem {
  id: string;
  strategy_id: string;
  symbol: string;
  created_at: string;
}

const SOURCE_META: Record<
  Strategy["source"],
  { label: string; variant: "primary" | "muted" | "default" }
> = {
  ai: { label: "AI 生成", variant: "primary" },
  template: { label: "模板", variant: "muted" },
  manual: { label: "手动", variant: "default" },
};

/** 兼容数组或 { data: [] } 形式的响应 */
function toArray<T>(data: unknown): T[] {
  if (Array.isArray(data)) return data as T[];
  if (data && typeof data === "object" && Array.isArray((data as any).data)) {
    return (data as any).data as T[];
  }
  return [];
}

async function fetchList<T>(url: string): Promise<T[]> {
  try {
    const res = await authFetch(url);
    if (!res.ok) return [];
    return toArray<T>(await res.json());
  } catch {
    return [];
  }
}

export default function DashboardPage() {
  const router = useRouter();
  const { user, token } = useAuthStore();
  const [checked, setChecked] = useState(false);

  const [strategies, setStrategies] = useState<Strategy[]>([]);
  const [backtests, setBacktests] = useState<BacktestListItem[]>([]);
  const [signals, setSignals] = useState<Signal[]>([]);
  const [loading, setLoading] = useState(true);

  useEffect(() => {
    if (!token) {
      router.push("/login");
    } else {
      setChecked(true);
    }
  }, [token, router]);

  useEffect(() => {
    if (!checked) return;
    let active = true;
    (async () => {
      setLoading(true);
      const [s, b, sig] = await Promise.all([
        fetchList<Strategy>("/api/strategies"),
        fetchList<BacktestListItem>("/api/backtests"),
        fetchList<Signal>("/api/signals"),
      ]);
      if (!active) return;
      // 信号按时间倒序
      sig.sort((a, b2) => b2.timestamp - a.timestamp);
      // 策略按更新时间倒序
      s.sort((a, b2) => new Date(b2.updated_at).getTime() - new Date(a.updated_at).getTime());
      setStrategies(s);
      setBacktests(b);
      setSignals(sig);
      setLoading(false);
    })();
    return () => {
      active = false;
    };
  }, [checked]);

  if (!checked) return <FullLoading text="加载中..." />;

  const stats = [
    {
      icon: BrainCircuit,
      label: "我的策略",
      value: strategies.length,
      color: "text-primary",
    },
    {
      icon: FlaskConical,
      label: "回测次数",
      value: backtests.length,
      color: "text-accent",
    },
    {
      icon: Radio,
      label: "活跃信号",
      value: signals.length,
      color: "text-emerald-400",
    },
  ];

  const recentStrategies = strategies.slice(0, 5);
  const recentSignals = signals.slice(0, 6);

  return (
    <div className="mx-auto max-w-7xl px-4 py-8">
      {/* 欢迎语 */}
      <div className="mb-8 flex flex-col justify-between gap-4 sm:flex-row sm:items-center">
        <div>
          <h1 className="text-2xl font-bold sm:text-3xl">
            欢迎回来，{user?.username || "交易者"}
          </h1>
          <p className="mt-1 text-muted-foreground">
            管理你的量化策略，查看最新信号与回测结果。
          </p>
        </div>
        <div className="flex gap-3">
          <Link href="/strategies/create">
            <Button>
              <Plus className="h-4 w-4" />
              创建策略
            </Button>
          </Link>
          <Link href="/backtest">
            <Button variant="outline">
              <Play className="h-4 w-4" />
              运行回测
            </Button>
          </Link>
        </div>
      </div>

      {/* 统计卡片 */}
      <div className="mb-8 grid gap-4 sm:grid-cols-3">
        {stats.map((s) => {
          const Icon = s.icon;
          return (
            <Card key={s.label}>
              <CardContent className="flex items-center justify-between p-6">
                <div>
                  <p className="text-sm text-muted-foreground">{s.label}</p>
                  <p className="mt-1 text-3xl font-bold tabular-nums">{s.value}</p>
                </div>
                <div className="rounded-lg bg-card p-3">
                  <Icon className={`h-6 w-6 ${s.color}`} />
                </div>
              </CardContent>
            </Card>
          );
        })}
      </div>

      {loading ? (
        <FullLoading text="加载数据中..." />
      ) : (
        <div className="grid gap-6 lg:grid-cols-2">
          {/* 我的策略 */}
          <Card>
            <CardHeader className="flex-row items-center justify-between space-y-0">
              <CardTitle>我的策略</CardTitle>
              <Link
                href="/strategies"
                className="inline-flex items-center text-sm text-primary hover:underline"
              >
                查看全部 <ArrowRight className="ml-1 h-3 w-3" />
              </Link>
            </CardHeader>
            <CardContent className="p-0">
              {recentStrategies.length === 0 ? (
                <div className="px-6 py-12 text-center text-sm text-muted-foreground">
                  暂无策略，
                  <Link href="/strategies/create" className="text-primary hover:underline">
                    立即创建
                  </Link>
                </div>
              ) : (
                <div className="divide-y divide-border">
                  {recentStrategies.map((st) => {
                    const src = SOURCE_META[st.source] ?? SOURCE_META.manual;
                    return (
                      <Link
                        key={st.id}
                        href={`/strategies/${st.id}`}
                        className="flex items-center justify-between px-6 py-3 transition-colors hover:bg-card"
                      >
                        <div className="min-w-0 flex-1">
                          <div className="flex items-center gap-2">
                            <span className="truncate font-medium">{st.name}</span>
                            <Badge variant={src.variant}>{src.label}</Badge>
                          </div>
                          <p className="mt-0.5 truncate text-xs text-muted-foreground">
                            {st.description || st.natural_language || "暂无描述"}
                          </p>
                        </div>
                        <span className="ml-4 shrink-0 text-xs text-muted-foreground">
                          {timeAgo(st.updated_at)}
                        </span>
                      </Link>
                    );
                  })}
                </div>
              )}
            </CardContent>
          </Card>

          {/* 最近信号 */}
          <Card>
            <CardHeader className="flex-row items-center justify-between space-y-0">
              <CardTitle>最近信号</CardTitle>
              <Link
                href="/signals"
                className="inline-flex items-center text-sm text-primary hover:underline"
              >
                查看全部 <ArrowRight className="ml-1 h-3 w-3" />
              </Link>
            </CardHeader>
            <CardContent className="p-0">
              {recentSignals.length === 0 ? (
                <div className="px-6 py-12 text-center text-sm text-muted-foreground">
                  暂无信号
                </div>
              ) : (
                <div className="divide-y divide-border">
                  {recentSignals.map((sig, idx) => {
                    const meta = SIGNAL_META[sig.signal as SignalType] ?? SIGNAL_META.HOLD;
                    return (
                      <Link
                        key={sig.id ?? idx}
                        href={`/markets/${sig.symbol}`}
                        className="flex items-center justify-between px-6 py-3 transition-colors hover:bg-card"
                      >
                        <div className="flex items-center gap-3">
                          <span
                            className={`inline-flex items-center rounded-md border px-2 py-0.5 text-xs font-medium ${meta.bg} ${meta.border} ${meta.color}`}
                          >
                            {meta.label}
                          </span>
                          <span className="font-medium">{sig.symbol}</span>
                        </div>
                        <div className="flex items-center gap-4 text-sm">
                          <span className="tabular-nums text-muted-foreground">
                            {formatPrice(sig.price)}
                          </span>
                          <span className="w-16 text-right text-xs text-muted-foreground">
                            {timeAgo(sig.timestamp)}
                          </span>
                        </div>
                      </Link>
                    );
                  })}
                </div>
              )}
            </CardContent>
          </Card>
        </div>
      )}

      {/* 快捷操作 */}
      <div className="mt-8">
        <h2 className="mb-4 text-lg font-semibold">快捷操作</h2>
        <div className="grid gap-4 sm:grid-cols-2">
          <Link href="/strategies/create">
            <Card className="transition-colors hover:border-primary/40">
              <CardContent className="flex items-center gap-4 p-6">
                <div className="rounded-lg bg-primary/10 p-3">
                  <Plus className="h-6 w-6 text-primary" />
                </div>
                <div>
                  <p className="font-medium">创建策略</p>
                  <p className="text-sm text-muted-foreground">用自然语言生成量化策略</p>
                </div>
                <ArrowRight className="ml-auto h-4 w-4 text-muted-foreground" />
              </CardContent>
            </Card>
          </Link>
          <Link href="/backtest">
            <Card className="transition-colors hover:border-primary/40">
              <CardContent className="flex items-center gap-4 p-6">
                <div className="rounded-lg bg-accent/10 p-3">
                  <Play className="h-6 w-6 text-accent" />
                </div>
                <div>
                  <p className="font-medium">运行回测</p>
                  <p className="text-sm text-muted-foreground">验证策略历史表现</p>
                </div>
                <ArrowRight className="ml-auto h-4 w-4 text-muted-foreground" />
              </CardContent>
            </Card>
          </Link>
        </div>
      </div>
    </div>
  );
}
