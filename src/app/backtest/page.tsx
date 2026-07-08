"use client";

import { useEffect, useState } from "react";
import { useRouter } from "next/navigation";
import { useAuthStore } from "@/store/auth";
import { apiRequest } from "@/lib/api";
import { Button } from "@/components/ui/button";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { Input, Select } from "@/components/ui/input";
import { Badge } from "@/components/ui/badge";
import { Loading, FullLoading } from "@/components/ui/loading";
import { EquityChart } from "@/components/charts/equity-chart";
import { MetricsGrid } from "@/components/charts/metrics-grid";
import type {
  Strategy,
  BacktestResult,
  CryptoSymbol,
  KlineInterval,
  Trade,
} from "@/types";
import { KLINE_INTERVALS, priceColor } from "@/types";
import { formatPrice, formatPercent, formatDate, cn } from "@/lib/utils";

const REASON_META: Record<
  Trade["reason"],
  { label: string; variant: "primary" | "success" | "danger" | "muted" }
> = {
  signal: { label: "信号", variant: "primary" },
  stop_loss: { label: "止损", variant: "danger" },
  take_profit: { label: "止盈", variant: "success" },
  end: { label: "结束", variant: "muted" },
};

export default function BacktestPage() {
  const { token } = useAuthStore();
  const router = useRouter();

  const [strategies, setStrategies] = useState<Strategy[]>([]);
  const [strategyId, setStrategyId] = useState("");

  const [symbolQuery, setSymbolQuery] = useState("");
  const [symbolResults, setSymbolResults] = useState<CryptoSymbol[]>([]);
  const [symbol, setSymbol] = useState("BTCUSDT");

  const [klineInterval, setKlineInterval] = useState<KlineInterval>("1d");
  const [initialCapital, setInitialCapital] = useState("10000");
  const [feeRate, setFeeRate] = useState("0.001");

  const now = new Date();
  const yearAgo = new Date();
  yearAgo.setFullYear(yearAgo.getFullYear() - 1);
  const [startDate, setStartDate] = useState(
    yearAgo.toISOString().split("T")[0]
  );
  const [endDate, setEndDate] = useState(now.toISOString().split("T")[0]);

  const [running, setRunning] = useState(false);
  const [result, setResult] = useState<BacktestResult | null>(null);
  const [error, setError] = useState("");

  useEffect(() => {
    if (!token) {
      router.replace("/login");
    }
  }, [token, router]);

  // 加载策略列表 & 读取 URL 参数预选
  useEffect(() => {
    if (!token) return;
    const params = new URLSearchParams(window.location.search);
    const urlSid = params.get("strategyId");

    apiRequest<{ strategies: Strategy[] }>("/api/strategies")
      .then((data) => {
        setStrategies(data.strategies || []);
        if (urlSid) {
          setStrategyId(urlSid);
        } else if (data.strategies?.length > 0) {
          setStrategyId(data.strategies[0].id);
        }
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

  const handleRun = async () => {
    if (!strategyId) {
      setError("请选择策略");
      return;
    }
    if (!symbol) {
      setError("请选择币种");
      return;
    }
    setRunning(true);
    setError("");
    setResult(null);
    try {
      const data = await apiRequest<{ result: BacktestResult }>(
        "/api/backtest",
        {
          method: "POST",
          body: JSON.stringify({
            strategyId,
            symbol,
            interval: klineInterval,
            startTime: new Date(startDate).getTime(),
            endTime: new Date(endDate).getTime(),
            initialCapital: Number(initialCapital),
            feeRate: Number(feeRate),
          }),
        }
      );
      setResult(data.result);
    } catch (err: unknown) {
      setError(err instanceof Error ? err.message : "回测失败");
    } finally {
      setRunning(false);
    }
  };

  if (!token) {
    return <FullLoading text="请先登录..." />;
  }

  return (
    <div className="mx-auto max-w-7xl px-4 py-8">
      <h1 className="mb-6 text-2xl font-bold">策略回测</h1>

      {error && (
        <div className="mb-4 rounded-md border border-danger/30 bg-danger/10 px-4 py-3 text-sm text-danger">
          {error}
        </div>
      )}

      {/* 配置区 */}
      <Card className="mb-6">
        <CardHeader>
          <CardTitle>回测配置</CardTitle>
        </CardHeader>
        <CardContent>
          <div className="grid gap-4 md:grid-cols-2 lg:grid-cols-3">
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

            <div>
              <label className="mb-2 block text-sm text-muted-foreground">
                K线周期
              </label>
              <Select
                value={klineInterval}
                onChange={(e) =>
                  setKlineInterval(e.target.value as KlineInterval)
                }
              >
                {KLINE_INTERVALS.map((k) => (
                  <option key={k.value} value={k.value}>
                    {k.label}
                  </option>
                ))}
              </Select>
            </div>

            <div>
              <label className="mb-2 block text-sm text-muted-foreground">
                初始资金
              </label>
              <Input
                type="number"
                value={initialCapital}
                onChange={(e) => setInitialCapital(e.target.value)}
              />
            </div>

            <div>
              <label className="mb-2 block text-sm text-muted-foreground">
                手续费率
              </label>
              <Input
                type="number"
                step="0.0001"
                value={feeRate}
                onChange={(e) => setFeeRate(e.target.value)}
              />
            </div>

            <div>
              <label className="mb-2 block text-sm text-muted-foreground">
                开始日期
              </label>
              <Input
                type="date"
                value={startDate}
                onChange={(e) => setStartDate(e.target.value)}
              />
            </div>

            <div>
              <label className="mb-2 block text-sm text-muted-foreground">
                结束日期
              </label>
              <Input
                type="date"
                value={endDate}
                onChange={(e) => setEndDate(e.target.value)}
              />
            </div>
          </div>

          <div className="mt-4">
            <Button onClick={handleRun} disabled={running} size="lg">
              {running ? <Loading text="回测中..." /> : "开始回测"}
            </Button>
          </div>
        </CardContent>
      </Card>

      {/* 结果区 */}
      {result && (
        <div className="space-y-6">
          {/* 关键指标卡片 */}
          <MetricsGrid metrics={result.metrics} />

          {/* 权益曲线 + 回撤 */}
          <Card>
            <CardHeader>
              <CardTitle>权益曲线与回撤</CardTitle>
            </CardHeader>
            <CardContent>
              <EquityChart equityCurve={result.equityCurve} />
            </CardContent>
          </Card>

          {/* 交易记录 */}
          <Card>
            <CardHeader>
              <CardTitle>交易记录（{result.trades.length} 笔）</CardTitle>
            </CardHeader>
            <CardContent>
              {result.trades.length === 0 ? (
                <p className="text-center text-sm text-muted-foreground">
                  无交易记录
                </p>
              ) : (
                <div className="overflow-x-auto">
                  <table className="w-full text-sm">
                    <thead>
                      <tr className="border-b border-border text-left text-xs text-muted-foreground">
                        <th className="py-2 pr-4 font-medium">入场时间</th>
                        <th className="py-2 pr-4 font-medium">入场价格</th>
                        <th className="py-2 pr-4 font-medium">出场时间</th>
                        <th className="py-2 pr-4 font-medium">出场价格</th>
                        <th className="py-2 pr-4 font-medium">盈亏</th>
                        <th className="py-2 pr-4 font-medium">原因</th>
                      </tr>
                    </thead>
                    <tbody>
                      {result.trades.map((trade, i) => {
                        const reasonMeta =
                          REASON_META[trade.reason] || REASON_META.signal;
                        return (
                          <tr
                            key={i}
                            className="border-b border-border/50"
                          >
                            <td className="py-2 pr-4 text-muted-foreground">
                              {formatDate(trade.entryTime, true)}
                            </td>
                            <td className="py-2 pr-4 tabular-nums">
                              {formatPrice(trade.entryPrice)}
                            </td>
                            <td className="py-2 pr-4 text-muted-foreground">
                              {formatDate(trade.exitTime, true)}
                            </td>
                            <td className="py-2 pr-4 tabular-nums">
                              {formatPrice(trade.exitPrice)}
                            </td>
                            <td
                              className={cn(
                                "py-2 pr-4 tabular-nums font-medium",
                                priceColor(trade.pnlPercent)
                              )}
                            >
                              {formatPercent(trade.pnlPercent)}
                            </td>
                            <td className="py-2 pr-4">
                              <Badge variant={reasonMeta.variant}>
                                {reasonMeta.label}
                              </Badge>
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
      )}
    </div>
  );
}
