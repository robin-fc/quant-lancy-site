"use client";

import { useEffect, useState } from "react";
import { useRouter, useParams } from "next/navigation";
import Link from "next/link";
import { useAuthStore } from "@/store/auth";
import { apiRequest } from "@/lib/api";
import { Button } from "@/components/ui/button";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { Input } from "@/components/ui/input";
import { Badge } from "@/components/ui/badge";
import { Loading, FullLoading } from "@/components/ui/loading";
import { StrategyConditionView } from "@/components/strategy-condition-view";
import type { Strategy, Signal, CryptoSymbol, SignalType } from "@/types";
import { SIGNAL_META } from "@/types";
import { formatPrice, formatPercent, formatDate, cn } from "@/lib/utils";

const SOURCE_BADGE: Record<
  string,
  { label: string; variant: "primary" | "success" | "muted" }
> = {
  ai: { label: "AI", variant: "primary" },
  template: { label: "模板", variant: "muted" },
  manual: { label: "手动", variant: "success" },
};

export default function StrategyDetailPage() {
  const { token } = useAuthStore();
  const router = useRouter();
  const params = useParams();
  const id = params.id as string;

  const [strategy, setStrategy] = useState<Strategy | null>(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState("");

  // 生成信号相关
  const [symbolQuery, setSymbolQuery] = useState("");
  const [symbolResults, setSymbolResults] = useState<CryptoSymbol[]>([]);
  const [symbol, setSymbol] = useState("BTCUSDT");
  const [generatingSignal, setGeneratingSignal] = useState(false);
  const [currentSignal, setCurrentSignal] = useState<Signal | null>(null);

  const [deleting, setDeleting] = useState(false);

  useEffect(() => {
    if (!token) {
      router.replace("/login");
    }
  }, [token, router]);

  useEffect(() => {
    if (!token || !id) return;
    setLoading(true);
    apiRequest<{ strategy: Strategy }>(`/api/strategies/${id}`)
      .then((data) => setStrategy(data.strategy))
      .catch((err: unknown) =>
        setError(err instanceof Error ? err.message : "加载策略失败")
      )
      .finally(() => setLoading(false));
  }, [token, id]);

  // 币种搜索（防抖）
  useEffect(() => {
    if (!symbolQuery.trim()) {
      setSymbolResults([]);
      return;
    }
    const timer = setTimeout(async () => {
      try {
        const data = await apiRequest<{ symbols: CryptoSymbol[] }>(
          `/api/crypto/search?q=${encodeURIComponent(symbolQuery)}`
        );
        setSymbolResults(data.symbols || []);
      } catch {
        /* 忽略搜索错误 */
      }
    }, 300);
    return () => clearTimeout(timer);
  }, [symbolQuery]);

  const handleGenerateSignal = async () => {
    if (!strategy || !symbol) return;
    setGeneratingSignal(true);
    setError("");
    try {
      const data = await apiRequest<{ signal: Signal }>(
        "/api/signals/generate",
        {
          method: "POST",
          body: JSON.stringify({ strategyId: strategy.id, symbol }),
        }
      );
      setCurrentSignal(data.signal);
    } catch (err: unknown) {
      setError(err instanceof Error ? err.message : "生成信号失败");
    } finally {
      setGeneratingSignal(false);
    }
  };

  const handleDelete = async () => {
    if (!strategy) return;
    if (!confirm("确定删除此策略？此操作不可撤销。")) return;
    setDeleting(true);
    try {
      await apiRequest(`/api/strategies/${strategy.id}`, { method: "DELETE" });
      router.push("/strategies");
    } catch (err: unknown) {
      setError(err instanceof Error ? err.message : "删除失败");
    } finally {
      setDeleting(false);
    }
  };

  if (!token) {
    return <FullLoading text="请先登录..." />;
  }

  if (loading) {
    return <FullLoading text="加载策略中..." />;
  }

  if (!strategy) {
    return (
      <div className="mx-auto max-w-4xl px-4 py-8">
        <p className="text-center text-muted-foreground">
          {error || "策略不存在"}
        </p>
        <div className="mt-4 text-center">
          <Link href="/strategies">
            <Button variant="outline">返回策略列表</Button>
          </Link>
        </div>
      </div>
    );
  }

  const sourceBadge = SOURCE_BADGE[strategy.source] || SOURCE_BADGE.manual;

  return (
    <div className="mx-auto max-w-4xl px-4 py-8">
      {error && (
        <div className="mb-4 rounded-md border border-danger/30 bg-danger/10 px-4 py-3 text-sm text-danger">
          {error}
        </div>
      )}

      {/* 头部信息 */}
      <div className="mb-6">
        <div className="flex items-center gap-3">
          <h1 className="text-2xl font-bold">{strategy.name}</h1>
          <Badge variant={sourceBadge.variant}>{sourceBadge.label}</Badge>
        </div>
        <p className="mt-2 text-sm text-muted-foreground">
          {strategy.description || "暂无描述"}
        </p>
        {strategy.natural_language && (
          <p className="mt-2 text-xs text-muted-foreground">
            原始描述：{strategy.natural_language}
          </p>
        )}
      </div>

      {/* 条件区 */}
      <div className="mb-6 grid gap-4 md:grid-cols-2">
        <Card>
          <CardHeader>
            <CardTitle className="text-base">
              入场条件（{strategy.entry_logic}）
            </CardTitle>
          </CardHeader>
          <CardContent>
            <StrategyConditionView
              conditions={strategy.entry_conditions}
              logic={strategy.entry_logic}
            />
          </CardContent>
        </Card>

        <Card>
          <CardHeader>
            <CardTitle className="text-base">
              出场条件（{strategy.exit_logic}）
            </CardTitle>
          </CardHeader>
          <CardContent>
            <StrategyConditionView
              conditions={strategy.exit_conditions}
              logic={strategy.exit_logic}
            />
          </CardContent>
        </Card>
      </div>

      {/* 仓位与风控 */}
      <Card className="mb-6">
        <CardHeader>
          <CardTitle className="text-base">仓位与风控</CardTitle>
        </CardHeader>
        <CardContent>
          <div className="grid grid-cols-3 gap-4">
            <div>
              <p className="text-xs text-muted-foreground">仓位比例</p>
              <p className="mt-1 text-lg font-bold tabular-nums">
                {formatPercent(strategy.position_size)}
              </p>
            </div>
            <div>
              <p className="text-xs text-muted-foreground">止损</p>
              <p className="mt-1 text-lg font-bold tabular-nums">
                {strategy.stop_loss != null
                  ? formatPercent(strategy.stop_loss)
                  : "未设置"}
              </p>
            </div>
            <div>
              <p className="text-xs text-muted-foreground">止盈</p>
              <p className="mt-1 text-lg font-bold tabular-nums">
                {strategy.take_profit != null
                  ? formatPercent(strategy.take_profit)
                  : "未设置"}
              </p>
            </div>
          </div>
        </CardContent>
      </Card>

      {/* 操作按钮 */}
      <div className="mb-6 flex flex-wrap gap-3">
        <Link href={`/backtest?strategyId=${strategy.id}`}>
          <Button>运行回测</Button>
        </Link>
      </div>

      {/* 生成信号 */}
      <Card className="mb-6">
        <CardHeader>
          <CardTitle className="text-base">生成交易信号</CardTitle>
        </CardHeader>
        <CardContent>
          <div className="mb-4 flex flex-wrap items-end gap-3">
            <div className="relative min-w-[200px] flex-1">
              <label className="mb-2 block text-sm text-muted-foreground">
                交易对
              </label>
              <Input
                placeholder="搜索币种"
                value={symbolQuery}
                onChange={(e) => setSymbolQuery(e.target.value)}
              />
              {symbolResults.length > 0 && (
                <div className="absolute z-10 mt-1 max-h-48 w-full overflow-auto rounded-md border border-border bg-card shadow-lg">
                  {symbolResults.map((s) => (
                    <button
                      key={s.symbol}
                      onClick={() => {
                        setSymbol(s.symbol);
                        setSymbolQuery("");
                        setSymbolResults([]);
                      }}
                      className="flex w-full items-center justify-between px-3 py-2 text-left text-sm hover:bg-background"
                    >
                      <span>{s.symbol}</span>
                      <span className="text-xs text-muted-foreground">
                        {s.name}
                      </span>
                    </button>
                  ))}
                </div>
              )}
            </div>
            <span className="whitespace-nowrap pb-2 text-sm">{symbol}</span>
            <Button
              onClick={handleGenerateSignal}
              disabled={generatingSignal}
            >
              {generatingSignal ? (
                <Loading text="生成中..." />
              ) : (
                "生成信号"
              )}
            </Button>
          </div>

          {currentSignal && (
            <div
              className={cn(
                "rounded-lg border p-4",
                SIGNAL_META[currentSignal.signal as SignalType].border,
                SIGNAL_META[currentSignal.signal as SignalType].bg
              )}
            >
              <div className="flex items-center justify-between">
                <span
                  className={cn(
                    "text-xl font-bold",
                    SIGNAL_META[currentSignal.signal as SignalType].color
                  )}
                >
                  {SIGNAL_META[currentSignal.signal as SignalType].label}
                </span>
                <span className="text-lg font-bold tabular-nums">
                  {formatPrice(currentSignal.price)}
                </span>
              </div>
              <p className="mt-2 text-sm text-muted-foreground">
                {currentSignal.reason}
              </p>
              <div className="mt-3">
                <div className="mb-1 flex items-center justify-between">
                  <span className="text-xs text-muted-foreground">
                    置信度
                  </span>
                  <span className="text-xs font-medium">
                    {(currentSignal.confidence * 100).toFixed(0)}%
                  </span>
                </div>
                <div className="h-2 w-full rounded-full bg-border">
                  <div
                    className="h-full rounded-full bg-primary transition-all"
                    style={{
                      width: `${currentSignal.confidence * 100}%`,
                    }}
                  />
                </div>
              </div>
            </div>
          )}
        </CardContent>
      </Card>

      {/* 删除 */}
      <div className="flex justify-end">
        <Button
          variant="danger"
          onClick={handleDelete}
          disabled={deleting}
        >
          {deleting ? <Loading text="删除中..." /> : "删除策略"}
        </Button>
      </div>
    </div>
  );
}
