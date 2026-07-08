"use client";

import { useEffect, useState, useCallback } from "react";
import { useRouter } from "next/navigation";
import { useAuthStore } from "@/store/auth";
import { apiRequest } from "@/lib/api";
import { Button } from "@/components/ui/button";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { Input, Select } from "@/components/ui/input";
import { FullLoading, Loading } from "@/components/ui/loading";
import type { Strategy, Signal, CryptoSymbol, SignalType } from "@/types";
import { SIGNAL_META } from "@/types";
import { formatPrice, formatDate, cn } from "@/lib/utils";

export default function SignalsPage() {
  const { token } = useAuthStore();
  const router = useRouter();

  const [strategies, setStrategies] = useState<Strategy[]>([]);
  const [strategyId, setStrategyId] = useState("");

  const [symbolQuery, setSymbolQuery] = useState("");
  const [symbolResults, setSymbolResults] = useState<CryptoSymbol[]>([]);
  const [symbol, setSymbol] = useState("BTCUSDT");

  const [generating, setGenerating] = useState(false);
  const [currentSignal, setCurrentSignal] = useState<Signal | null>(null);
  const [history, setHistory] = useState<Signal[]>([]);
  const [error, setError] = useState("");

  useEffect(() => {
    if (!token) {
      router.replace("/login");
    }
  }, [token, router]);

  // 加载策略列表
  useEffect(() => {
    if (!token) return;
    apiRequest<{ strategies: Strategy[] }>("/api/strategies")
      .then((data) => {
        setStrategies(data.strategies || []);
        if (data.strategies?.length > 0) setStrategyId(data.strategies[0].id);
      })
      .catch(() => {});
  }, [token]);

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

  // 加载历史信号
  const loadHistory = useCallback(async () => {
    if (!strategyId || !symbol) return;
    try {
      const data = await apiRequest<{ signals: Signal[] }>(
        `/api/signals?strategyId=${encodeURIComponent(
          strategyId
        )}&symbol=${encodeURIComponent(symbol)}`
      );
      setHistory(data.signals || []);
    } catch {
      /* 忽略历史加载错误 */
    }
  }, [strategyId, symbol]);

  useEffect(() => {
    loadHistory();
  }, [loadHistory]);

  const handleGenerate = async () => {
    if (!strategyId) {
      setError("请选择策略");
      return;
    }
    if (!symbol) {
      setError("请选择币种");
      return;
    }
    setGenerating(true);
    setError("");
    try {
      const data = await apiRequest<{ signal: Signal }>(
        "/api/signals/generate",
        {
          method: "POST",
          body: JSON.stringify({ strategyId, symbol }),
        }
      );
      setCurrentSignal(data.signal);
      loadHistory();
    } catch (err: unknown) {
      setError(err instanceof Error ? err.message : "生成信号失败");
    } finally {
      setGenerating(false);
    }
  };

  if (!token) {
    return <FullLoading text="请先登录..." />;
  }

  return (
    <div className="mx-auto max-w-5xl px-4 py-8">
      <h1 className="mb-6 text-2xl font-bold">交易信号</h1>

      {error && (
        <div className="mb-4 rounded-md border border-danger/30 bg-danger/10 px-4 py-3 text-sm text-danger">
          {error}
        </div>
      )}

      {/* 配置区 */}
      <Card className="mb-6">
        <CardContent className="pt-6">
          <div className="grid gap-4 md:grid-cols-2">
            <div>
              <label className="mb-2 block text-sm text-muted-foreground">
                策略
              </label>
              <Select
                value={strategyId}
                onChange={(e) => setStrategyId(e.target.value)}
              >
                <option value="">请选择策略</option>
                {strategies.map((s) => (
                  <option key={s.id} value={s.id}>
                    {s.name}
                  </option>
                ))}
              </Select>
            </div>

            <div className="relative">
              <label className="mb-2 block text-sm text-muted-foreground">
                交易对
              </label>
              <div className="flex items-center gap-2">
                <Input
                  placeholder="搜索币种"
                  value={symbolQuery}
                  onChange={(e) => setSymbolQuery(e.target.value)}
                />
                <span className="whitespace-nowrap text-sm">{symbol}</span>
              </div>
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
          </div>

          <div className="mt-4">
            <Button onClick={handleGenerate} disabled={generating} size="lg">
              {generating ? (
                <Loading text="生成中..." />
              ) : (
                "生成信号"
              )}
            </Button>
          </div>
        </CardContent>
      </Card>

      {/* 当前信号 */}
      {currentSignal && (
        <Card
          className={cn(
            "mb-6 border-2",
            SIGNAL_META[currentSignal.signal as SignalType].border
          )}
        >
          <CardContent className="pt-6">
            <div className="flex flex-col gap-4">
              <div className="flex items-center justify-between">
                <div>
                  <p className="text-sm text-muted-foreground">当前信号</p>
                  <div
                    className={cn(
                      "mt-1 inline-flex items-center rounded-lg border px-6 py-3 text-3xl font-bold",
                      SIGNAL_META[currentSignal.signal as SignalType].bg,
                      SIGNAL_META[currentSignal.signal as SignalType].border,
                      SIGNAL_META[currentSignal.signal as SignalType].color
                    )}
                  >
                    {SIGNAL_META[currentSignal.signal as SignalType].label}
                  </div>
                </div>
                <div className="text-right">
                  <p className="text-sm text-muted-foreground">价格</p>
                  <p className="text-2xl font-bold tabular-nums">
                    {formatPrice(currentSignal.price)}
                  </p>
                </div>
              </div>

              <div>
                <p className="mb-1 text-sm text-muted-foreground">原因</p>
                <p className="text-sm">{currentSignal.reason}</p>
              </div>

              <div>
                <div className="mb-1 flex items-center justify-between">
                  <span className="text-sm text-muted-foreground">
                    置信度
                  </span>
                  <span className="text-sm font-medium">
                    {(currentSignal.confidence * 100).toFixed(0)}%
                  </span>
                </div>
                <div className="h-2 w-full rounded-full bg-border">
                  <div
                    className={cn(
                      "h-full rounded-full transition-all",
                      currentSignal.signal === "SELL"
                        ? "bg-red-500"
                        : currentSignal.signal === "BUY"
                          ? "bg-emerald-500"
                          : "bg-zinc-500"
                    )}
                    style={{
                      width: `${currentSignal.confidence * 100}%`,
                    }}
                  />
                </div>
              </div>
            </div>
          </CardContent>
        </Card>
      )}

      {/* 历史信号 */}
      <Card>
        <CardHeader>
          <CardTitle>历史信号</CardTitle>
        </CardHeader>
        <CardContent>
          {history.length === 0 ? (
            <p className="text-center text-sm text-muted-foreground">
              暂无历史信号
            </p>
          ) : (
            <div className="overflow-x-auto">
              <table className="w-full text-sm">
                <thead>
                  <tr className="border-b border-border text-left text-xs text-muted-foreground">
                    <th className="py-2 pr-4 font-medium">时间</th>
                    <th className="py-2 pr-4 font-medium">信号</th>
                    <th className="py-2 pr-4 font-medium">价格</th>
                    <th className="py-2 pr-4 font-medium">置信度</th>
                    <th className="py-2 pr-4 font-medium">原因</th>
                  </tr>
                </thead>
                <tbody>
                  {history.map((sig, i) => {
                    const meta =
                      SIGNAL_META[sig.signal as SignalType] ||
                      SIGNAL_META.HOLD;
                    return (
                      <tr
                        key={sig.id || i}
                        className="border-b border-border/50"
                      >
                        <td className="py-2 pr-4 text-muted-foreground">
                          {formatDate(sig.timestamp, true)}
                        </td>
                        <td
                          className={cn(
                            "py-2 pr-4 font-medium",
                            meta.color
                          )}
                        >
                          {meta.label}
                        </td>
                        <td className="py-2 pr-4 tabular-nums">
                          {formatPrice(sig.price)}
                        </td>
                        <td className="py-2 pr-4 tabular-nums">
                          {(sig.confidence * 100).toFixed(0)}%
                        </td>
                        <td className="py-2 pr-4 text-muted-foreground">
                          {sig.reason}
                        </td>
                      </tr>
                    );
                  })}
                </tbody>
              </table>
            </div>
          )}
        </CardContent>
      </Card>
    </div>
  );
}
