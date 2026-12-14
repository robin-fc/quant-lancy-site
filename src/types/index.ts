/**
 * quant-lancy-site 全局类型定义
 * 加密货币量化交易：AI 策略生成 + 回测 + 实时信号
 */

/* ============================== 加密货币行情 ============================== */

/** K 线周期 */
export type KlineInterval =
  | "15m"
  | "1h"
  | "4h"
  | "1d"
  | "1w";

/** K 线数据 */
export interface Kline {
  openTime: number;
  open: number;
  high: number;
  low: number;
  close: number;
  volume: number;
  closeTime: number;
}

/** 交易标的元信息 */
export interface CryptoSymbol {
  symbol: string; // 如 BTCUSDT
  baseAsset: string; // 如 BTC
  quoteAsset: string; // 如 USDT
  name: string;
}

/** 24h 行情统计 */
export interface Ticker {
  symbol: string;
  lastPrice: number;
  priceChange: number;
  priceChangePercent: number;
  high: number;
  low: number;
  volume: number;
  quoteVolume: number;
}

/* ============================== 策略模型 ============================== */

/** 指标类型 —— 回测引擎据此计算指标序列 */
export type IndicatorType =
  | "PRICE"
  | "SMA"
  | "EMA"
  | "RSI"
  | "MACD"
  | "MACD_SIGNAL"
  | "MACD_HIST"
  | "BOLL_UPPER"
  | "BOLL_MIDDLE"
  | "BOLL_LOWER"
  | "VOLUME";

/** 条件操作符 */
export type Operator =
  | "cross_above" // 上穿
  | "cross_below" // 下穿
  | "greater_than" // 大于
  | "less_than"; // 小于

/** 条件右侧目标：固定值或另一指标 */
export type ConditionTarget =
  | { kind: "value"; value: number }
  | { kind: "indicator"; indicator: IndicatorType; params: Record<string, number> };

/** 策略单条条件 */
export interface StrategyCondition {
  indicator: IndicatorType;
  params: Record<string, number>;
  operator: Operator;
  target: ConditionTarget;
}

/** 多条件组合逻辑 */
export type LogicGate = "AND" | "OR";

/** 策略结构化定义（AI 生成 / 模板 / 手动编辑均可产出此结构） */
export interface Strategy {
  id: string;
  user_id: string;
  name: string;
  description: string;
  natural_language: string; // 用户原始自然语言输入
  entry_conditions: StrategyCondition[];
  exit_conditions: StrategyCondition[];
  entry_logic: LogicGate;
  exit_logic: LogicGate;
  position_size: number; // 每次建仓占总资金比例 0~1
  stop_loss?: number; // 止损比例（如 0.05 = 5%）
  take_profit?: number; // 止盈比例
  is_public: boolean;
  source: "ai" | "template" | "manual";
  created_at: string;
  updated_at: string;
}

/** AI 生成策略的请求/响应 */
export interface GenerateStrategyRequest {
  prompt: string;
  symbol?: string;
}

export interface GenerateStrategyResponse {
  strategy: Omit<Strategy, "id" | "user_id" | "created_at" | "updated_at">;
  ai_explanation: string;
  warnings: string[];
  fallback: boolean; // 是否降级生成
}

/* ============================== 回测 ============================== */

export interface BacktestConfig {
  strategyId: string;
  symbol: string;
  interval: KlineInterval;
  startTime: number;
  endTime: number;
  initialCapital: number;
  feeRate: number; // 单边手续费率，如 0.001
  slippageRate?: number; // 单边滑点比例，如 0.0005
}

/** 单笔交易记录 */
export interface Trade {
  entryTime: number;
  entryPrice: number;
  exitTime: number;
  exitPrice: number;
  quantity: number;
  pnl: number; // 绝对盈亏
  pnlPercent: number; // 百分比盈亏
  reason: "signal" | "stop_loss" | "take_profit" | "end";
  holdBars: number;
}

/** 权益曲线点 */
export interface EquityPoint {
  time: number;
  equity: number;
  drawdown: number; // 当前回撤 0~1
}

/** 回测关键指标 */
export interface BacktestMetrics {
  totalReturn: number; // 总收益率
  annualizedReturn: number | null; // 年化收益率；数值溢出时不可用
  maxDrawdown: number; // 最大回撤
  sharpeRatio: number; // 夏普比率
  sortinoRatio: number; // 索提诺比率
  winRate: number; // 胜率
  totalTrades: number;
  winTrades: number;
  lossTrades: number;
  profitFactor: number | null; // 收益因子 = 总盈利 / 总亏损；无亏损而有盈利时无有限值
  averageWin: number;
  averageLoss: number;
  averageHoldBars: number;
  maxConsecutiveWins: number;
  maxConsecutiveLosses: number;
}

/** 回测完整结果 */
export interface BacktestResult {
  config: BacktestConfig;
  metrics: BacktestMetrics;
  trades: Trade[];
  equityCurve: EquityPoint[];
  buyPoints: { time: number; price: number }[];
  sellPoints: { time: number; price: number }[];
  klineCount: number;
}

/* ============================== 信号 ============================== */

export type SignalType = "BUY" | "SELL" | "HOLD";

export interface Signal {
  id?: string;
  symbol: string;
  strategy_id: string;
  strategy_name?: string;
  signal: SignalType;
  price: number;
  timestamp: number;
  reason: string;
  confidence: number; // 0~1
}

/* ============================== 技术指标计算结果 ============================== */

export interface IndicatorSet {
  sma: Record<string, (number | null)[]>; // key 如 "20"
  ema: Record<string, (number | null)[]>;
  rsi: Record<string, (number | null)[]>;
  macd: {
    macd: (number | null)[];
    signal: (number | null)[];
    hist: (number | null)[];
  };
  boll: Record<string, { upper: (number | null)[]; middle: (number | null)[]; lower: (number | null)[] }>;
}

/* ============================== 用户与鉴权 ============================== */

export interface Profile {
  id: string;
  email: string;
  username: string;
  avatar_url?: string;
  created_at: string;
}

export interface AuthSession {
  user: Profile | null;
  token: string | null;
}

/* ============================== Supabase 数据库类型 ============================== */

export interface Database {
  public: {
    Tables: {
      profiles: {
        Row: {
          id: string;
          email: string;
          username: string;
          avatar_url: string | null;
          created_at: string;
        };
        Insert: {
          id: string;
          email: string;
          username: string;
          avatar_url?: string | null;
          created_at?: string;
        };
        Update: {
          email?: string;
          username?: string;
          avatar_url?: string | null;
        };
      };
      strategies: {
        Row: {
          id: string;
          user_id: string;
          name: string;
          description: string;
          natural_language: string;
          entry_conditions: StrategyCondition[];
          exit_conditions: StrategyCondition[];
          entry_logic: LogicGate;
          exit_logic: LogicGate;
          position_size: number;
          stop_loss: number | null;
          take_profit: number | null;
          is_public: boolean;
          source: string;
          created_at: string;
          updated_at: string;
        };
        Insert: {
          id?: string;
          user_id: string;
          name: string;
          description: string;
          natural_language: string;
          entry_conditions: StrategyCondition[];
          exit_conditions: StrategyCondition[];
          entry_logic: LogicGate;
          exit_logic: LogicGate;
          position_size: number;
          stop_loss?: number | null;
          take_profit?: number | null;
          is_public?: boolean;
          source?: string;
          created_at?: string;
          updated_at?: string;
        };
        Update: Partial<Database["public"]["Tables"]["strategies"]["Insert"]>;
      };
      backtests: {
        Row: {
          id: string;
          user_id: string;
          strategy_id: string;
          symbol: string;
          interval: string;
          start_time: number;
          end_time: number;
          initial_capital: number;
          fee_rate: number;
          result: BacktestResult;
          metrics: BacktestMetrics;
          created_at: string;
        };
        Insert: {
          id?: string;
          user_id: string;
          strategy_id: string;
          symbol: string;
          interval: string;
          start_time: number;
          end_time: number;
          initial_capital: number;
          fee_rate: number;
          result: BacktestResult;
          metrics: BacktestMetrics;
          created_at?: string;
        };
        Update: Partial<Database["public"]["Tables"]["backtests"]["Insert"]>;
      };
      signals: {
        Row: {
          id: string;
          symbol: string;
          strategy_id: string;
          signal: string;
          price: number;
          timestamp: number;
          reason: string;
          confidence: number;
          created_at: string;
        };
        Insert: {
          id?: string;
          symbol: string;
          strategy_id: string;
          signal: string;
          price: number;
          timestamp: number;
          reason: string;
          confidence: number;
          created_at?: string;
        };
        Update: Partial<Database["public"]["Tables"]["signals"]["Insert"]>;
      };
      watchlist: {
        Row: {
          id: string;
          user_id: string;
          symbol: string;
          created_at: string;
        };
        Insert: {
          id?: string;
          user_id: string;
          symbol: string;
          created_at?: string;
        };
        Update: Partial<Database["public"]["Tables"]["watchlist"]["Insert"]>;
      };
    };
  };
}

/* ============================== 常量 ============================== */

/** 默认加密货币池 */
export const DEFAULT_CRYPTOS: CryptoSymbol[] = [
  { symbol: "BTCUSDT", baseAsset: "BTC", quoteAsset: "USDT", name: "Bitcoin" },
  { symbol: "ETHUSDT", baseAsset: "ETH", quoteAsset: "USDT", name: "Ethereum" },
  { symbol: "BNBUSDT", baseAsset: "BNB", quoteAsset: "USDT", name: "BNB" },
  { symbol: "SOLUSDT", baseAsset: "SOL", quoteAsset: "USDT", name: "Solana" },
  { symbol: "XRPUSDT", baseAsset: "XRP", quoteAsset: "USDT", name: "XRP" },
  { symbol: "ADAUSDT", baseAsset: "ADA", quoteAsset: "USDT", name: "Cardano" },
  { symbol: "DOGEUSDT", baseAsset: "DOGE", quoteAsset: "USDT", name: "Dogecoin" },
  { symbol: "AVAXUSDT", baseAsset: "AVAX", quoteAsset: "USDT", name: "Avalanche" },
  { symbol: "LINKUSDT", baseAsset: "LINK", quoteAsset: "USDT", name: "Chainlink" },
  { symbol: "DOTUSDT", baseAsset: "DOT", quoteAsset: "USDT", name: "Polkadot" },
  { symbol: "MATICUSDT", baseAsset: "MATIC", quoteAsset: "USDT", name: "Polygon" },
  { symbol: "LTCUSDT", baseAsset: "LTC", quoteAsset: "USDT", name: "Litecoin" },
];

/** K 线周期元信息 */
export const KLINE_INTERVALS: { value: KlineInterval; label: string; seconds: number }[] = [
  { value: "15m", label: "15分钟", seconds: 15 * 60 },
  { value: "1h", label: "1小时", seconds: 60 * 60 },
  { value: "4h", label: "4小时", seconds: 4 * 60 * 60 },
  { value: "1d", label: "1天", seconds: 24 * 60 * 60 },
  { value: "1w", label: "1周", seconds: 7 * 24 * 60 * 60 },
];

/** 信号元信息（颜色/标签） */
export const SIGNAL_META: Record<SignalType, { label: string; color: string; bg: string; border: string }> = {
  BUY: { label: "买入", color: "text-emerald-400", bg: "bg-emerald-500/10", border: "border-emerald-500/30" },
  SELL: { label: "卖出", color: "text-red-400", bg: "bg-red-500/10", border: "border-red-500/30" },
  HOLD: { label: "持有", color: "text-zinc-400", bg: "bg-zinc-500/10", border: "border-zinc-500/30" },
};

/** 指标元信息 */
export const INDICATOR_META: Record<IndicatorType, { label: string; desc: string; defaultParams: Record<string, number> }> = {
  PRICE: { label: "价格", desc: "收盘价", defaultParams: {} },
  SMA: { label: "简单移动均线", desc: "SMA(n)", defaultParams: { period: 20 } },
  EMA: { label: "指数移动均线", desc: "EMA(n)", defaultParams: { period: 20 } },
  RSI: { label: "相对强弱指标", desc: "RSI(n)", defaultParams: { period: 14 } },
  MACD: { label: "MACD线", desc: "MACD(fast,slow,signal)", defaultParams: { fast: 12, slow: 26, signal: 9 } },
  MACD_SIGNAL: { label: "MACD信号线", desc: "DEA", defaultParams: { fast: 12, slow: 26, signal: 9 } },
  MACD_HIST: { label: "MACD柱状图", desc: "柱状图", defaultParams: { fast: 12, slow: 26, signal: 9 } },
  BOLL_UPPER: { label: "布林带上轨", desc: "上轨", defaultParams: { period: 20, stdDev: 2 } },
  BOLL_MIDDLE: { label: "布林带中轨", desc: "中轨", defaultParams: { period: 20, stdDev: 2 } },
  BOLL_LOWER: { label: "布林带下轨", desc: "下轨", defaultParams: { period: 20, stdDev: 2 } },
  VOLUME: { label: "成交量", desc: "成交量", defaultParams: {} },
};

/** 操作符元信息 */
export const OPERATOR_META: Record<Operator, { label: string; desc: string }> = {
  cross_above: { label: "上穿", desc: "由下向上穿越" },
  cross_below: { label: "下穿", desc: "由上向下穿越" },
  greater_than: { label: "大于", desc: "当前值大于目标" },
  less_than: { label: "小于", desc: "当前值小于目标" },
};

/** 涨跌颜色（加密货币惯例：涨绿跌红） */
export const priceColor = (change: number): string => {
  if (change > 0) return "text-emerald-400";
  if (change < 0) return "text-red-400";
  return "text-zinc-400";
};

/** 应用名称 */
export const APP_NAME = "Quant Lancy";
export const APP_DESC = "加密货币 AI 量化策略平台";
