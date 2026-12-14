import type { IndicatorType, Kline, KlineInterval, Operator, Strategy, StrategyCondition } from "@/types";

export type ResearchStrategy = Pick<Strategy, "name" | "entry_conditions" | "exit_conditions" | "entry_logic" | "exit_logic" | "position_size" | "stop_loss" | "take_profit">;
export const INTERVALS: Record<KlineInterval, number> = { "15m": 900000, "1h": 3600000, "4h": 14400000, "1d": 86400000, "1w": 604800000 };
const indicators = ["PRICE", "VOLUME", "SMA", "EMA", "RSI", "MACD", "MACD_SIGNAL", "MACD_HIST", "BOLL_UPPER", "BOLL_MIDDLE", "BOLL_LOWER"];
function object(value: unknown): Record<string, unknown> {
  if (!value || typeof value !== "object" || Array.isArray(value)) throw new Error("需要 JSON 对象");
  return value as Record<string, unknown>;
}
function finite(value: unknown, label: string): number {
  if (typeof value !== "number" || !Number.isFinite(value)) throw new Error(`${label} 必须是有限数值`);
  return value;
}
export function validateStrategy(value: unknown): ResearchStrategy {
  const s = object(value);
  if (typeof s.name !== "string" || !s.name.trim() || s.name.length > 80) throw new Error("策略名称需为 1–80 个字符");
  for (const gate of ["entry_logic", "exit_logic"]) if (!["AND", "OR"].includes(String(s[gate]))) throw new Error("条件逻辑只能是 AND 或 OR");
  const validateIndicator = (raw: Record<string, unknown>) => {
    if (!indicators.includes(String(raw.indicator))) throw new Error("不支持的指标");
    const params = object(raw.params);
    for (const [key, v] of Object.entries(params)) {
      const n = finite(v, key);
      if (!["period", "fast", "slow", "signal", "stdDev"].includes(key) || n <= 0 || n > 500 || (key !== "stdDev" && !Number.isInteger(n))) throw new Error("指标周期需为 1–500 整数；标准差倍数需为正数");
    }
    if (String(raw.indicator).startsWith("MACD") && Number(params.fast ?? 12) >= Number(params.slow ?? 26)) throw new Error("MACD fast 必须小于 slow");
    return { indicator: raw.indicator as IndicatorType, params: Object.fromEntries(Object.entries(params).map(([key, value]) => [key, value as number])) };
  };
  const cleanConditions: Record<string, StrategyCondition[]> = {};
  for (const side of ["entry_conditions", "exit_conditions"]) {
    const conditions = s[side];
    if (!Array.isArray(conditions) || !conditions.length || conditions.length > 12) throw new Error("入场与出场各需 1–12 条条件");
    cleanConditions[side] = conditions.map(raw => {
      const c = object(raw); const left = validateIndicator(c);
      if (!["cross_above", "cross_below", "greater_than", "less_than"].includes(String(c.operator))) throw new Error("不支持的操作符");
      const target = object(c.target);
      let cleanTarget: StrategyCondition["target"];
      if (target.kind === "indicator") cleanTarget = { kind: "indicator", ...validateIndicator(target) };
      else if (target.kind === "value") cleanTarget = { kind: "value", value: finite(target.value, "条件目标") };
      else throw new Error("条件目标需为 value 或 indicator");
      return { ...left, operator: c.operator as Operator, target: cleanTarget };
    });
  }
  const size = finite(s.position_size, "仓位比例");
  if (size <= 0 || size > 1) throw new Error("仓位比例需大于 0 且不超过 1");
  for (const key of ["stop_loss", "take_profit"]) if (s[key] !== undefined && (finite(s[key], key) <= 0 || Number(s[key]) >= 1)) throw new Error("止损/止盈需在 0 与 1 之间；不用时删除字段");
  // Only retain supported public fields; never persist arbitrary AI response properties.
  return { ...Object.fromEntries(["name", "entry_logic", "exit_logic", "position_size", "stop_loss", "take_profit"].filter(k => s[k] !== undefined).map(k => [k, s[k]])), entry_conditions: cleanConditions.entry_conditions, exit_conditions: cleanConditions.exit_conditions } as ResearchStrategy;
}
export function validateKlines(klines: Kline[], interval: KlineInterval): Kline[] {
  if (!(interval in INTERVALS)) throw new Error("不支持的 K 线周期");
  if (klines.length < 3 || klines.length > 20000) throw new Error("需要 3–20000 根 K 线");
  const step = INTERVALS[interval];
  klines.forEach((k, i) => {
    for (const [key, v] of Object.entries(k)) finite(v, `第 ${i + 1} 行 ${key}`);
    if (![k.openTime, k.closeTime, k.open, k.high, k.low, k.close, k.volume].every(Number.isFinite) || k.openTime < 0 || !Number.isSafeInteger(k.openTime) || k.closeTime !== k.openTime + step - 1 || k.closeTime >= Date.now()) throw new Error(`第 ${i + 1} 行时间错误或 K 线尚未收盘`);
    if (Math.min(k.open, k.high, k.low, k.close) <= 0 || k.volume < 0 || k.high < Math.max(k.open, k.close, k.low) || k.low > Math.min(k.open, k.close, k.high)) throw new Error(`第 ${i + 1} 行 OHLCV 不合法`);
    if (i && k.openTime - klines[i - 1].openTime !== step) throw new Error(`第 ${i + 1} 行存在重复、无序或周期缺口，请先修复数据`);
  });
  return klines;
}
export function parseOHLCV(text: string, interval: KlineInterval): Kline[] {
  let rows: Record<string, unknown>[];
  if (text.trim().startsWith("[")) { const parsed: unknown = JSON.parse(text); if (!Array.isArray(parsed)) throw new Error("需要 JSON 数组"); rows = parsed.map(object); }
  else {
    const lines = text.trim().replace(/^\uFEFF/, "").split(/\r?\n/);
    const headers = lines.shift()!.split(",").map(x => x.trim());
    if (new Set(headers).size !== headers.length || headers.some(x => !x)) throw new Error("CSV 表头不能重复或为空");
    if (!["openTime", "open", "high", "low", "close", "volume"].every(x => headers.includes(x))) throw new Error("CSV 表头需包含 openTime,open,high,low,close,volume");
    rows = lines.filter(x => x.trim()).map((line, index) => {
      const cells = line.split(",");
      if (cells.length !== headers.length) throw new Error(`CSV 第 ${index + 2} 行列数与表头不一致`);
      return Object.fromEntries(cells.map((v, i) => [headers[i], v.trim()]));
    });
  }
  const bars = rows.map((row, i) => {
    const time = row.openTime;
    let openTime: number;
    if (typeof time === "number" || (typeof time === "string" && /^\d+$/.test(time))) openTime = Number(time);
    else { if (!/T.*(Z|[+-]\d{2}:\d{2})$/.test(String(time))) throw new Error(`第 ${i + 1} 行 openTime 需为毫秒时间戳或带时区 ISO 时间`); openTime = Date.parse(String(time)); }
    const number = (key: string) => {
      const value = row[key];
      if (value === undefined || value === null || (typeof value === "string" && !value.trim())) throw new Error(`第 ${i + 1} 行缺少 ${key}`);
      if (typeof value !== "number" && (typeof value !== "string" || !/^[+-]?(?:\d+(?:\.\d*)?|\.\d+)(?:[eE][+-]?\d+)?$/.test(value.trim()))) throw new Error(`第 ${i + 1} 行 ${key} 必须是合法数值`);
      return finite(Number(value), `第 ${i + 1} 行 ${key}`);
    };
    return { openTime, open: number("open"), high: number("high"), low: number("low"), close: number("close"), volume: number("volume"), closeTime: openTime + INTERVALS[interval] - 1 };
  });
  return validateKlines(bars, interval);
}
export function demoKlines(interval: KlineInterval): Kline[] {
  let previous = 100;
  return Array.from({ length: 240 }, (_, i) => {
    const open = previous;
    const close = 100 + i * 0.04 + Math.sin(i / 9) * 12 + Math.cos(i / 23) * 6;
    previous = close;
    const openTime = Date.UTC(interval === "1w" ? 2020 : 2024, 0, 1) + i * INTERVALS[interval];
    return { openTime, open, high: Math.max(open, close) + 1, low: Math.min(open, close) - 1, close, volume: 100 + i % 13, closeTime: openTime + INTERVALS[interval] - 1 };
  });
}
export const RESEARCH_TEMPLATES: ResearchStrategy[] = [
  { name: "双均线趋势 · SMA 10/30", entry_logic: "AND", exit_logic: "AND", position_size: 0.95, entry_conditions: [{ indicator: "SMA", params: { period: 10 }, operator: "cross_above", target: { kind: "indicator", indicator: "SMA", params: { period: 30 } } }], exit_conditions: [{ indicator: "SMA", params: { period: 10 }, operator: "cross_below", target: { kind: "indicator", indicator: "SMA", params: { period: 30 } } }] },
  { name: "RSI 均值回归 · 14/30/70", entry_logic: "AND", exit_logic: "AND", position_size: 0.9, entry_conditions: [{ indicator: "RSI", params: { period: 14 }, operator: "less_than", target: { kind: "value", value: 30 } }], exit_conditions: [{ indicator: "RSI", params: { period: 14 }, operator: "greater_than", target: { kind: "value", value: 70 } }] },
];
