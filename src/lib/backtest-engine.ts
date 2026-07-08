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
  const closes = klines.map((k) => k.close);
  const volumes = klines.map((k) => k.volume);
  const cache = new IndicatorCache(closes, volumes);
  const n = klines.length;

  let cash = config.initialCapital;
  let position = 0; // 持仓数量（币）
  let entryPrice = 0;
  let entryTime = 0;
  let entryIndex = 0;
  let entryFee = 0;

  const trades: Trade[] = [];
  const equityCurve: EquityPoint[] = [];
  const buyPoints: { time: number; price: number }[] = [];
  const sellPoints: { time: number; price: number }[] = [];
  let peakEquity = config.initialCapital;

  // 每根 K 线的权益收益率（用于夏普）
  const returns: number[] = [];
  let prevEquity = config.initialCapital;

  for (let i = 0; i < n; i++) {
    const kline = klines[i];
    const close = kline.close;

    // —— 持仓中：检查是否平仓 ——
    if (position > 0) {
      let shouldExit = false;
      let reason: Trade["reason"] = "signal";
      let exitPrice = close;

      // 止损
      if (strategy.stop_loss && kline.low <= entryPrice * (1 - strategy.stop_loss)) {
        shouldExit = true;
        reason = "stop_loss";
        exitPrice = entryPrice * (1 - strategy.stop_loss);
      }
      // 止盈
      if (
        !shouldExit &&
        strategy.take_profit &&
        kline.high >= entryPrice * (1 + strategy.take_profit)
      ) {
        shouldExit = true;
        reason = "take_profit";
        exitPrice = entryPrice * (1 + strategy.take_profit);
      }
      // 出场信号
      if (!shouldExit && evalConditions(strategy.exit_conditions, strategy.exit_logic, cache, i)) {
        shouldExit = true;
        reason = "signal";
        exitPrice = close;
      }

      if (shouldExit) {
        const exitValue = position * exitPrice;
        const exitFee = exitValue * config.feeRate;
        cash += exitValue - exitFee;
        const cost = position * entryPrice + entryFee;
        const pnl = exitValue - exitFee - cost;
        const pnlPercent = cost > 0 ? pnl / cost : 0;
        trades.push({
          entryTime,
          entryPrice,
          exitTime: kline.openTime,
          exitPrice,
          quantity: position,
          pnl,
          pnlPercent,
          reason,
          holdBars: i - entryIndex,
        });
        sellPoints.push({ time: kline.openTime, price: exitPrice });
        position = 0;
      }
    }

    // —— 空仓：检查是否建仓 ——
    if (position === 0 && i < n - 1) {
      if (evalConditions(strategy.entry_conditions, strategy.entry_logic, cache, i)) {
        const useCapital = cash * strategy.position_size;
        const buyValue = useCapital;
        entryFee = buyValue * config.feeRate;
        position = (buyValue - entryFee) / close;
        entryPrice = close;
        entryTime = kline.openTime;
        entryIndex = i;
        cash -= buyValue;
        buyPoints.push({ time: kline.openTime, price: close });
      }
    }

    // —— 权益曲线 ——
    const equity = cash + position * close;
    if (equity > peakEquity) peakEquity = equity;
    const drawdown = peakEquity > 0 ? (peakEquity - equity) / peakEquity : 0;
    equityCurve.push({ time: kline.openTime, equity, drawdown });

    if (prevEquity > 0) returns.push((equity - prevEquity) / prevEquity);
    prevEquity = equity;
  }

  // —— 收盘强制平仓 ——
  if (position > 0) {
    const lastClose = closes[n - 1];
    const exitValue = position * lastClose;
    const exitFee = exitValue * config.feeRate;
    cash += exitValue - exitFee;
    const cost = position * entryPrice + entryFee;
    const pnl = exitValue - exitFee - cost;
    trades.push({
      entryTime,
      entryPrice,
      exitTime: klines[n - 1].openTime,
      exitPrice: lastClose,
      quantity: position,
      pnl,
      pnlPercent: cost > 0 ? pnl / cost : 0,
      reason: "end",
      holdBars: n - 1 - entryIndex,
    });
    sellPoints.push({ time: klines[n - 1].openTime, price: lastClose });
  }

  const metrics = calculateMetrics(trades, returns, equityCurve, config, klines.length);

  return {
    config,
    metrics,
    trades,
    equityCurve,
    buyPoints,
    sellPoints,
    klineCount: n,
  };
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
      : 0;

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
      ? downsideReturns.reduce((s, r) => s + r * r, 0) / downsideReturns.length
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
    annualizedReturn,
    maxDrawdown,
    sharpeRatio,
    sortinoRatio,
    winRate,
    totalTrades: trades.length,
    winTrades: winTrades.length,
    lossTrades: lossTrades.length,
    profitFactor: isFinite(profitFactor) ? profitFactor : 0,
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
