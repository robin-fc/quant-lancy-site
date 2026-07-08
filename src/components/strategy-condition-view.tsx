"use client";

import {
  type StrategyCondition,
  type LogicGate,
  type IndicatorType,
  type ConditionTarget,
  INDICATOR_META,
  OPERATOR_META,
} from "@/types";
import { cn } from "@/lib/utils";

/** 格式化指标为技术记号：如 RSI(14)、EMA(12)、MACD(12, 26, 9) */
function formatIndicator(indicator: IndicatorType, params: Record<string, number>): string {
  const meta = INDICATOR_META[indicator];
  const defaultParams = meta.defaultParams;
  const keys = Object.keys(defaultParams);
  if (keys.length === 0) {
    return meta.label;
  }
  const values = keys.map((k) => params[k] ?? defaultParams[k]);
  return `${indicator}(${values.join(", ")})`;
}

/** 格式化条件右侧目标 */
function formatTarget(target: ConditionTarget): string {
  if (target.kind === "value") {
    return String(target.value);
  }
  return formatIndicator(target.indicator, target.params);
}

/** 将单条条件翻译为可读文字，如 "RSI(14) 小于 30"、"EMA(12) 上穿 EMA(26)" */
export function formatCondition(condition: StrategyCondition): string {
  const indicatorText = formatIndicator(condition.indicator, condition.params);
  const operatorText = OPERATOR_META[condition.operator].label;
  const targetText = formatTarget(condition.target);
  return `${indicatorText} ${operatorText} ${targetText}`;
}

interface StrategyConditionViewProps {
  conditions: StrategyCondition[];
  logic: LogicGate;
  className?: string;
}

export function StrategyConditionView({
  conditions,
  logic,
  className,
}: StrategyConditionViewProps) {
  if (!conditions || conditions.length === 0) {
    return <p className="text-sm text-muted-foreground">暂无条件</p>;
  }

  return (
    <div className={cn("flex flex-col gap-2", className)}>
      {conditions.map((condition, index) => (
        <div key={index} className="flex flex-col gap-2">
          {index > 0 && (
            <div className="flex items-center">
              <span
                className={cn(
                  "rounded px-2 py-0.5 text-xs font-bold",
                  logic === "AND"
                    ? "bg-primary/10 text-primary"
                    : "bg-accent/10 text-accent"
                )}
              >
                {logic}
              </span>
            </div>
          )}
          <div className="flex items-center gap-2 rounded-md border border-border bg-background px-3 py-2">
            <span className="text-sm text-foreground">
              {formatCondition(condition)}
            </span>
          </div>
        </div>
      ))}
    </div>
  );
}
