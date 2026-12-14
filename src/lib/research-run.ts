import type { BacktestConfig, BacktestResult, Kline } from "../types";
import { runBacktest } from "./backtest-engine";
import { validateKlines, validateStrategy, type ResearchStrategy } from "./research";

export type ResearchRun = { id: string; name: string; source: string; strategy: ResearchStrategy; data: Kline[]; result: BacktestResult };
export const RUNS_KEY = "quant-research-runs-v1";

export function restoreRun(value: unknown): ResearchRun {
  if (!value || typeof value !== "object") throw new Error("保存记录无效");
  const item = value as ResearchRun;
  if (typeof item.id !== "string" || !item.id || item.id.length > 80 || typeof item.source !== "string" || item.source.length > 200 || !Array.isArray(item.data)) throw new Error("保存记录无效");
  const strategy = validateStrategy(item.strategy);
  const raw = item.result?.config;
  if (!raw || typeof raw.symbol !== "string" || raw.symbol.length > 40) throw new Error("回测配置无效");
  const data = validateKlines(item.data, raw.interval).map(({ openTime, closeTime, open, high, low, close, volume }) => ({ openTime, closeTime, open, high, low, close, volume }));
  const config: BacktestConfig = {
    strategyId: "local", symbol: raw.symbol, interval: raw.interval,
    startTime: data[0].openTime, endTime: data[data.length - 1].closeTime,
    initialCapital: raw.initialCapital, feeRate: raw.feeRate, slippageRate: raw.slippageRate ?? 0,
  };
  return { id: item.id, name: strategy.name, source: item.source, strategy, data, result: runBacktest(strategy, data, config) };
}

export function readRuns(storage: Pick<Storage, "getItem">): ResearchRun[] {
  const raw: unknown = JSON.parse(storage.getItem(RUNS_KEY) || "[]");
  if (!Array.isArray(raw) || raw.length > 4) throw new Error("保存记录无效");
  return raw.map(restoreRun);
}

export function saveRun(storage: Pick<Storage, "getItem" | "setItem">, run: ResearchRun): ResearchRun[] {
  // Read storage even before the comparison panel has been restored this session.
  // Invalid existing records must fail before writing, so a new run cannot erase them.
  const next = [restoreRun(run), ...readRuns(storage).filter(item => item.id !== run.id)].slice(0, 4);
  storage.setItem(RUNS_KEY, JSON.stringify(next));
  return next;
}
