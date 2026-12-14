/**
 * 技术指标计算模块（纯函数，无第三方依赖）
 * 所有函数返回与输入等长的数组，未满足计算周期的位置为 null
 */
import type { IndicatorType } from "@/types";

/** 简单移动平均 */
export function SMA(values: number[], period: number): (number | null)[] {
  const result: (number | null)[] = new Array(values.length).fill(null);
  if (period <= 0) return result;
  let sum = 0;
  for (let i = 0; i < values.length; i++) {
    sum += values[i];
    if (i >= period) sum -= values[i - period];
    if (i >= period - 1) result[i] = sum / period;
  }
  return result;
}

/** 指数移动平均 */
export function EMA(values: number[], period: number): (number | null)[] {
  const result: (number | null)[] = new Array(values.length).fill(null);
  if (period <= 0 || values.length < period) return result;
  const k = 2 / (period + 1);
  // 用前 period 个值的 SMA 作为种子
  let seed = 0;
  for (let i = 0; i < period; i++) seed += values[i];
  let ema = seed / period;
  result[period - 1] = ema;
  for (let i = period; i < values.length; i++) {
    ema = values[i] * k + ema * (1 - k);
    result[i] = ema;
  }
  return result;
}

/** 相对强弱指标（Wilder 平滑法） */
export function RSI(values: number[], period: number): (number | null)[] {
  const result: (number | null)[] = new Array(values.length).fill(null);
  if (period <= 0 || values.length < period + 1) return result;

  let avgGain = 0;
  let avgLoss = 0;
  for (let i = 1; i <= period; i++) {
    const change = values[i] - values[i - 1];
    if (change >= 0) avgGain += change;
    else avgLoss -= change;
  }
  avgGain /= period;
  avgLoss /= period;
  result[period] = avgLoss === 0 ? (avgGain === 0 ? 50 : 100) : 100 - 100 / (1 + avgGain / avgLoss);

  for (let i = period + 1; i < values.length; i++) {
    const change = values[i] - values[i - 1];
    const gain = change >= 0 ? change : 0;
    const loss = change < 0 ? -change : 0;
    avgGain = (avgGain * (period - 1) + gain) / period;
    avgLoss = (avgLoss * (period - 1) + loss) / period;
    result[i] = avgLoss === 0 ? (avgGain === 0 ? 50 : 100) : 100 - 100 / (1 + avgGain / avgLoss);
  }
  return result;
}

/** MACD 指标 */
export function MACD(
  values: number[],
  fast: number,
  slow: number,
  signal: number
): { macd: (number | null)[]; signal: (number | null)[]; hist: (number | null)[] } {
  const emaFast = EMA(values, fast);
  const emaSlow = EMA(values, slow);
  const n = values.length;
  const macd: (number | null)[] = new Array(n).fill(null);
  for (let i = 0; i < n; i++) {
    if (emaFast[i] !== null && emaSlow[i] !== null) {
      macd[i] = emaFast[i]! - emaSlow[i]!;
    }
  }

  // signal line = EMA(macd) 仅对非 null 部分计算
  const signalLine: (number | null)[] = new Array(n).fill(null);
  const firstValid = macd.findIndex((v) => v !== null);
  if (firstValid !== -1 && n - firstValid >= signal) {
    const macdValues = macd.slice(firstValid).map((v) => v as number);
    const emaSignal = EMA(macdValues, signal);
    for (let i = 0; i < emaSignal.length; i++) {
      signalLine[firstValid + i] = emaSignal[i];
    }
  }

  const hist: (number | null)[] = new Array(n).fill(null);
  for (let i = 0; i < n; i++) {
    if (macd[i] !== null && signalLine[i] !== null) {
      hist[i] = macd[i]! - signalLine[i]!;
    }
  }
  return { macd, signal: signalLine, hist };
}

/** 布林带 */
export function BollingerBands(
  values: number[],
  period: number,
  stdDev: number
): { upper: (number | null)[]; middle: (number | null)[]; lower: (number | null)[] } {
  const middle = SMA(values, period);
  const upper: (number | null)[] = new Array(values.length).fill(null);
  const lower: (number | null)[] = new Array(values.length).fill(null);
  for (let i = period - 1; i < values.length; i++) {
    const mean = middle[i]!;
    let variance = 0;
    for (let j = i - period + 1; j <= i; j++) {
      variance += (values[j] - mean) ** 2;
    }
    const sd = Math.sqrt(variance / period);
    upper[i] = mean + stdDev * sd;
    lower[i] = mean - stdDev * sd;
  }
  return { upper, middle, lower };
}

/**
 * 统一指标计算入口
 * 根据指标类型与参数计算序列
 */
export function computeIndicator(
  type: IndicatorType,
  params: Record<string, number>,
  closes: number[],
  volumes: number[]
): (number | null)[] {
  switch (type) {
    case "PRICE":
      return closes.slice();
    case "VOLUME":
      return volumes.slice();
    case "SMA":
      return SMA(closes, params.period ?? 20);
    case "EMA":
      return EMA(closes, params.period ?? 20);
    case "RSI":
      return RSI(closes, params.period ?? 14);
    case "MACD":
      return MACD(closes, params.fast ?? 12, params.slow ?? 26, params.signal ?? 9).macd;
    case "MACD_SIGNAL":
      return MACD(closes, params.fast ?? 12, params.slow ?? 26, params.signal ?? 9).signal;
    case "MACD_HIST":
      return MACD(closes, params.fast ?? 12, params.slow ?? 26, params.signal ?? 9).hist;
    case "BOLL_UPPER":
      return BollingerBands(closes, params.period ?? 20, params.stdDev ?? 2).upper;
    case "BOLL_MIDDLE":
      return BollingerBands(closes, params.period ?? 20, params.stdDev ?? 2).middle;
    case "BOLL_LOWER":
      return BollingerBands(closes, params.period ?? 20, params.stdDev ?? 2).lower;
    default:
      return new Array(closes.length).fill(null);
  }
}

/**
 * 指标缓存（回测引擎用）
 * 同一指标+参数只计算一次
 */
export class IndicatorCache {
  private cache = new Map<string, (number | null)[]>();

  constructor(
    private closes: number[],
    private volumes: number[]
  ) {}

  get(type: IndicatorType, params: Record<string, number>): (number | null)[] {
    const key = `${type}:${JSON.stringify(params)}`;
    const cached = this.cache.get(key);
    if (cached) return cached;
    const series = computeIndicator(type, params, this.closes, this.volumes);
    this.cache.set(key, series);
    return series;
  }
}
