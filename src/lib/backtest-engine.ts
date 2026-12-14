/**
 * 回测引擎 + 实时信号生成
 * 纯函数：输入 K 线与策略，输出回测结果 / 信号
 */
import type {
  Strategy,
  StrategyCondition,
  Kline,
  KlineInterval,
  BacktestConfig,
  BacktestResult,
  BacktestMetrics,
  Trade,
  EquityPoint,
  Signal,
  SignalType,
  ConditionTarget,
  LogicGate,
} from "@/types";
import { IndicatorCache } from "./indicators";
import { validateKlines, validateStrategy } from "./research";

/** 获取条件右侧目标序列 */
function getTargetSeries(
  target: ConditionTarget,
  cache: IndicatorCache,
  length: number
): (number | null)[] {
  if (target.kind === "value") {
    return new Array(length).fill(target.value);
  }
  return cache.get(target.indicator, target.params);
}

/** 评估单条条件在索引 i 的布尔值 */
function evalCondition(
  condition: StrategyCondition,
  cache: IndicatorCache,
  i: number
): boolean {
  const left = cache.get(condition.indicator, condition.params);
  const right = getTargetSeries(condition.target, cache, left.length);
  const lv = left[i];
  const rv = right[i];
  if (lv === null || rv === null) return false;

  switch (condition.operator) {
    case "greater_than":
      return lv > rv;
    case "less_than":
      return lv < rv;
    case "cross_above": {
      if (i === 0) return false;
      const lvPrev = left[i - 1];
      const rvPrev = right[i - 1];
      if (lvPrev === null || rvPrev === null) return false;
      return lvPrev <= rvPrev && lv > rv;
    }
    case "cross_below": {
      if (i === 0) return false;
      const lvPrev = left[i - 1];
      const rvPrev = right[i - 1];
      if (lvPrev === null || rvPrev === null) return false;
      return lvPrev >= rvPrev && lv < rv;
    }
    default:
      return false;
  }
}

/** 评估多条件组合 */
function evalConditions(
  conditions: StrategyCondition[],
  logic: LogicGate,
  cache: IndicatorCache,
  i: number
): boolean {
  if (conditions.length === 0) return false;
  if (logic === "AND") return conditions.every((c) => evalCondition(c, cache, i));
  return conditions.some((c) => evalCondition(c, cache, i));
}

/** 每年周期数（用于年化） */
const ANNUAL_PERIODS: Record<KlineInterval, number> = {
  "15m": 365 * 24 * 4,
  "1h": 365 * 24,
  "4h": 365 * 6,
  "1d": 365,
  "1w": 52,
};

/**
 * 运行回测
 * @param strategy 策略
 * @param klines K 线数据（按时间升序）
 * @param config 回测配置
 */
export function runBacktest(
  strategy: Pick<
    Strategy,
    | "entry_conditions"
    | "exit_conditions"
    | "entry_logic"
    | "exit_logic"
    | "position_size"
    | "stop_loss"
    | "take_profit"
  >,
  klines: Kline[],
  config: BacktestConfig
): BacktestResult {
  validateStrategy({ ...strategy, name: "回测策略" });
  validateKlines(klines, config.interval);
  if (!Number.isFinite(config.initialCapital) || config.initialCapital <= 0 || config.initialCapital > 1e12) throw new Error("本金需大于 0 且不超过 1 万亿");
  const slippage = config.slippageRate ?? 0;
  for (const cost of [config.feeRate, slippage]) if (!Number.isFinite(cost) || cost < 0 || cost > 0.1) throw new Error("手续费与滑点需在 0–10% 之间");
  const cache = new IndicatorCache(klines.map(k => k.close), klines.map(k => k.volume));
  const series = [...strategy.entry_conditions, ...strategy.exit_conditions].flatMap(c => [cache.get(c.indicator, c.params), getTargetSeries(c.target, cache, klines.length)]);
  if (series.some(values => !values.slice(0, -2).some(v => v !== null))) throw new Error("数据不足以完成指标预热和下一根成交，请增加数据或缩短周期");
  let cash = config.initialCapital;
  let position = 0;
  let entryPrice = 0;
  let entryTime = 0;
  let entryIndex = 0;
  let entryCost = 0;
  let peak = cash;
  let previous = cash;
  const trades: Trade[] = [];
  const equityCurve: EquityPoint[] = [];
  const buyPoints: { time: number; price: number }[] = [];
  const sellPoints: { time: number; price: number }[] = [];
  const returns: number[] = [];
  const sell = (price: number, i: number, reason: Trade["reason"], time: number) => {
    const exitPrice = price * (1 - slippage);
    const proceeds = position * exitPrice * (1 - config.feeRate);
    cash += proceeds;
    trades.push({ entryTime, entryPrice, exitTime: time, exitPrice, quantity: position, pnl: proceeds - entryCost, pnlPercent: (proceeds - entryCost) / entryCost, reason, holdBars: i - entryIndex });
    sellPoints.push({ time, price: exitPrice });
    position = 0;
  };
  for (let i = 0; i < klines.length; i++) {
    const k = klines[i];
    const hadPosition = position > 0;
    // Only the previous completed candle can generate an open-market fill.
    if (hadPosition && i && evalConditions(strategy.exit_conditions, strategy.exit_logic, cache, i - 1)) sell(k.open, i, "signal", k.openTime);
    if (!hadPosition && i && i < klines.length - 1 && evalConditions(strategy.entry_conditions, strategy.entry_logic, cache, i - 1)) {
      entryCost = cash * strategy.position_size;
      entryPrice = k.open * (1 + slippage);
      position = entryCost / (entryPrice * (1 + config.feeRate));
      cash -= entryCost;
      entryTime = k.openTime;
      entryIndex = i;
      buyPoints.push({ time: entryTime, price: entryPrice });
    }
    if (position > 0) {
      const stop = strategy.stop_loss ? entryPrice * (1 - strategy.stop_loss) : 0;
      const take = strategy.take_profit ? entryPrice * (1 + strategy.take_profit) : Infinity;
      // With no intrabar path, resolve ambiguous candles conservatively: stop first.
      if (k.low <= stop) sell(Math.min(k.open, stop), i, "stop_loss", k.closeTime);
      else if (k.high >= take) sell(take, i, "take_profit", k.closeTime);
    }
    if (i === klines.length - 1 && position > 0) sell(k.close, i, "end", k.closeTime);
    const equity = cash + position * k.close;
    if (!Number.isFinite(equity) || !Number.isFinite(cash)) throw new Error("价格或仓位超出可计算数值范围，请检查数据");
    peak = Math.max(peak, equity);
    equityCurve.push({ time: k.closeTime, equity, drawdown: (peak - equity) / peak });
    returns.push(equity / previous - 1);
    previous = equity;
  }
  const metrics = calculateMetrics(trades, returns, equityCurve, config, klines.length);
  return { config, metrics, trades, equityCurve, buyPoints, sellPoints, klineCount: klines.length };
}

/** 计算回测指标 */
function calculateMetrics(
  trades: Trade[],
  returns: number[],
  equityCurve: EquityPoint[],
  config: BacktestConfig,
  klineCount: number
): BacktestMetrics {
  const finalEquity = equityCurve.length > 0 ? equityCurve[equityCurve.length - 1].equity : config.initialCapital;
  const totalReturn = (finalEquity - config.initialCapital) / config.initialCapital;

  // 年化
  const annualPeriods = ANNUAL_PERIODS[config.interval] || 365;
  const periods = klineCount;
  const years = periods / annualPeriods;
  const annualizedReturn =
    years > 0 && finalEquity > 0
      ? Math.pow(finalEquity / config.initialCapital, 1 / years) - 1
      : finalEquity === 0 ? -1 : 0;

  // 最大回撤
  const maxDrawdown = equityCurve.reduce((max, p) => Math.max(max, p.drawdown), 0);

  // 夏普 / 索提诺（无风险利率=0）
  const validReturns = returns.filter((r) => isFinite(r));
  const avgReturn = validReturns.length > 0 ? validReturns.reduce((a, b) => a + b, 0) / validReturns.length : 0;
  const variance =
    validReturns.length > 0
      ? validReturns.reduce((s, r) => s + (r - avgReturn) ** 2, 0) / validReturns.length
      : 0;
  const stdDev = Math.sqrt(variance);
  const sharpeRatio = stdDev > 0 ? (avgReturn / stdDev) * Math.sqrt(annualPeriods) : 0;

  const downsideReturns = validReturns.filter((r) => r < 0);
  const downsideVariance =
    downsideReturns.length > 0
      ? downsideReturns.reduce((s, r) => s + r * r, 0) / validReturns.length
      : 0;
  const downsideDev = Math.sqrt(downsideVariance);
  const sortinoRatio = downsideDev > 0 ? (avgReturn / downsideDev) * Math.sqrt(annualPeriods) : 0;

  // 交易统计
  const winTrades = trades.filter((t) => t.pnl > 0);
  const lossTrades = trades.filter((t) => t.pnl < 0);
  const totalWin = winTrades.reduce((s, t) => s + t.pnl, 0);
  const totalLoss = Math.abs(lossTrades.reduce((s, t) => s + t.pnl, 0));
  const winRate = trades.length > 0 ? winTrades.length / trades.length : 0;
  const profitFactor = totalLoss > 0 ? totalWin / totalLoss : totalWin > 0 ? Infinity : 0;
  const averageWin = winTrades.length > 0 ? totalWin / winTrades.length : 0;
  const averageLoss = lossTrades.length > 0 ? totalLoss / lossTrades.length : 0;
  const averageHoldBars = trades.length > 0 ? trades.reduce((s, t) => s + t.holdBars, 0) / trades.length : 0;

  // 最大连胜/连亏
  let maxConsecutiveWins = 0;
  let maxConsecutiveLosses = 0;
  let curWin = 0;
  let curLoss = 0;
  for (const t of trades) {
    if (t.pnl > 0) {
      curWin++;
      curLoss = 0;
      maxConsecutiveWins = Math.max(maxConsecutiveWins, curWin);
    } else if (t.pnl < 0) {
      curLoss++;
      curWin = 0;
      maxConsecutiveLosses = Math.max(maxConsecutiveLosses, curLoss);
    } else {
      curWin = 0;
      curLoss = 0;
    }
  }

  return {
    totalReturn,
    annualizedReturn: Number.isFinite(annualizedReturn) ? annualizedReturn : null,
    maxDrawdown,
    sharpeRatio,
    sortinoRatio,
    winRate,
    totalTrades: trades.length,
    winTrades: winTrades.length,
    lossTrades: lossTrades.length,
    profitFactor: isFinite(profitFactor) ? profitFactor : null,
    averageWin,
    averageLoss,
    averageHoldBars,
    maxConsecutiveWins,
    maxConsecutiveLosses,
  };
}

/**
 * 生成实时信号（基于最近一根 K 线）
 */
export function generateSignal(
  strategy: Pick<
    Strategy,
    "entry_conditions" | "exit_conditions" | "entry_logic" | "exit_logic" | "name"
  >,
  klines: Kline[],
  symbol: string,
  hasPosition = false
): Signal {
  const closes = klines.map((k) => k.close);
  const volumes = klines.map((k) => k.volume);
  const cache = new IndicatorCache(closes, volumes);
  const i = klines.length - 1;
  const price = closes[i];

  const entryMet = evalConditions(strategy.entry_conditions, strategy.entry_logic, cache, i);
  const exitMet = evalConditions(strategy.exit_conditions, strategy.exit_logic, cache, i);

  let signal: SignalType = "HOLD";
  let reason = "无明确信号";

  if (hasPosition && exitMet) {
    signal = "SELL";
    reason = "满足出场条件";
  } else if (!hasPosition && entryMet) {
    signal = "BUY";
    reason = "满足入场条件";
  } else if (!hasPosition && !entryMet) {
    signal = "HOLD";
    reason = "未满足入场条件";
  } else if (hasPosition && !exitMet) {
    signal = "HOLD";
    reason = "持仓中，未满足出场条件";
  }

  // 置信度：满足条件数 / 总条件数
  const entryCount = strategy.entry_conditions.length;
  const metCount = strategy.entry_conditions.filter((c) => evalCondition(c, cache, i)).length;
  const confidence = entryCount > 0 ? metCount / entryCount : 0.5;

  return {
    symbol,
    strategy_id: "",
    strategy_name: strategy.name,
    signal,
    price,
    timestamp: klines[i].openTime,
    reason,
    confidence: signal === "HOLD" ? confidence : Math.max(confidence, 0.5),
  };
}
