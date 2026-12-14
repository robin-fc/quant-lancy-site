"use client";

import type { BacktestMetrics } from "@/types";
import { formatPercent, formatNumber, cn } from "@/lib/utils";

interface MetricsGridProps {
  metrics: BacktestMetrics;
}

export function MetricsGrid({ metrics }: MetricsGridProps) {
  const items = [
    {
      label: "总收益率",
      value: formatPercent(metrics.totalReturn),
      color: metrics.totalReturn >= 0 ? "text-emerald-400" : "text-red-400",
    },
    {
      label: "年化收益",
      value: metrics.annualizedReturn === null ? "不适用" : formatPercent(metrics.annualizedReturn),
      color: metrics.annualizedReturn === null ? "text-muted-foreground" : metrics.annualizedReturn >= 0 ? "text-emerald-400" : "text-red-400",
    },
    {
      label: "最大回撤",
      value: formatPercent(metrics.maxDrawdown),
      color: "text-red-400",
    },
    {
      label: "夏普比率",
      value: formatNumber(metrics.sharpeRatio),
      color: metrics.sharpeRatio >= 0 ? "text-emerald-400" : "text-red-400",
    },
    {
      label: "胜率",
      value: formatPercent(metrics.winRate),
      color: metrics.winRate >= 0.5 ? "text-emerald-400" : "text-red-400",
    },
    {
      label: "交易次数",
      value: formatNumber(metrics.totalTrades, 0),
      color: "text-foreground",
    },
    {
      label: "收益因子",
      value: metrics.profitFactor === null ? "无亏损" : formatNumber(metrics.profitFactor),
      color: metrics.profitFactor === null ? "text-muted-foreground" : metrics.profitFactor >= 1 ? "text-emerald-400" : "text-red-400",
    },
    {
      label: "平均持仓",
      value: `${formatNumber(metrics.averageHoldBars, 1)} 根`,
      color: "text-foreground",
    },
  ];

  return (
    <div className="grid grid-cols-2 gap-3 md:grid-cols-4">
      {items.map((item) => (
        <div
          key={item.label}
          className="rounded-lg border border-border bg-card p-4"
        >
          <p className="text-xs text-muted-foreground">{item.label}</p>
          <p
            className={cn(
              "mt-1 text-xl font-bold tabular-nums",
              item.color
            )}
          >
            {item.value}
          </p>
        </div>
      ))}
    </div>
  );
}
