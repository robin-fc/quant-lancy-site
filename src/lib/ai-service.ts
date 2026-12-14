/**
 * AI 策略生成服务
 * 将自然语言策略描述转换为结构化策略定义
 * 明确标记的本地策略模板；模型解析见 user-model.ts
 */
import type { Strategy } from "@/types";

/* ============================== 降级模板 ============================== */

interface FallbackTemplate {
  keywords: string[];
  name: string;
  build: () => Omit<Strategy, "id" | "user_id" | "created_at" | "updated_at">;
  explanation: string;
}

const FALLBACK_TEMPLATES: FallbackTemplate[] = [
  {
    keywords: ["均线", "金叉", "ma", "sma", "ema", "交叉", "趋势"],
    name: "双均线金叉策略",
    build: () => ({
      name: "双均线金叉策略",
      description: "短期均线上穿长期均线买入，下穿卖出",
      natural_language: "",
      entry_conditions: [
        {
          indicator: "EMA",
          params: { period: 12 },
          operator: "cross_above",
          target: { kind: "indicator", indicator: "EMA", params: { period: 26 } },
        },
      ],
      exit_conditions: [
        {
          indicator: "EMA",
          params: { period: 12 },
          operator: "cross_below",
          target: { kind: "indicator", indicator: "EMA", params: { period: 26 } },
        },
      ],
      entry_logic: "AND",
      exit_logic: "AND",
      position_size: 0.95,
      stop_loss: 0.08,
      take_profit: 0.2,
      is_public: false,
      source: "template",
    }),
    explanation: "基于12日与26日指数移动均线的金叉/死叉。短期均线上穿长期均线（金叉）视为上升趋势确立，买入；下穿（死叉）视为趋势结束，卖出。适合趋势行情。",
  },
  {
    keywords: ["rsi", "超卖", "超买", "相对强弱", "反弹"],
    name: "RSI 超卖反弹策略",
    build: () => ({
      name: "RSI 超卖反弹策略",
      description: "RSI 低于30买入，高于70卖出",
      natural_language: "",
      entry_conditions: [
        {
          indicator: "RSI",
          params: { period: 14 },
          operator: "less_than",
          target: { kind: "value", value: 30 },
        },
      ],
      exit_conditions: [
        {
          indicator: "RSI",
          params: { period: 14 },
          operator: "greater_than",
          target: { kind: "value", value: 70 },
        },
      ],
      entry_logic: "AND",
      exit_logic: "AND",
      position_size: 0.9,
      stop_loss: 0.05,
      take_profit: 0.15,
      is_public: false,
      source: "template",
    }),
    explanation: "基于14日RSI指标。RSI低于30视为超卖（可能超跌反弹），买入；RSI高于70视为超买，卖出。适合震荡行情，趋势行情中可能频繁误信号。",
  },
  {
    keywords: ["布林", "boll", "突破", "band"],
    name: "布林带突破策略",
    build: () => ({
      name: "布林带突破策略",
      description: "价格跌破下轨买入，突破上轨卖出",
      natural_language: "",
      entry_conditions: [
        {
          indicator: "PRICE",
          params: {},
          operator: "less_than",
          target: { kind: "indicator", indicator: "BOLL_LOWER", params: { period: 20, stdDev: 2 } },
        },
      ],
      exit_conditions: [
        {
          indicator: "PRICE",
          params: {},
          operator: "greater_than",
          target: { kind: "indicator", indicator: "BOLL_UPPER", params: { period: 20, stdDev: 2 } },
        },
      ],
      entry_logic: "AND",
      exit_logic: "AND",
      position_size: 0.9,
      stop_loss: 0.05,
      take_profit: 0.12,
      is_public: false,
      source: "template",
    }),
    explanation: "基于20日布林带（2倍标准差）。价格跌破下轨视为超卖反弹机会，买入；突破上轨视为短期过热，卖出。本质是均值回归策略。",
  },
  {
    keywords: ["macd", "柱状", "dif", "dea"],
    name: "MACD 金叉策略",
    build: () => ({
      name: "MACD 金叉策略",
      description: "MACD线上穿信号线买入，下穿卖出",
      natural_language: "",
      entry_conditions: [
        {
          indicator: "MACD",
          params: { fast: 12, slow: 26, signal: 9 },
          operator: "cross_above",
          target: { kind: "indicator", indicator: "MACD_SIGNAL", params: { fast: 12, slow: 26, signal: 9 } },
        },
      ],
      exit_conditions: [
        {
          indicator: "MACD",
          params: { fast: 12, slow: 26, signal: 9 },
          operator: "cross_below",
          target: { kind: "indicator", indicator: "MACD_SIGNAL", params: { fast: 12, slow: 26, signal: 9 } },
        },
      ],
      entry_logic: "AND",
      exit_logic: "AND",
      position_size: 0.95,
      stop_loss: 0.06,
      take_profit: 0.18,
      is_public: false,
      source: "template",
    }),
    explanation: "基于MACD指标（12,26,9）。MACD线上穿信号线（金叉）为多头信号，买入；下穿（死叉）为空头信号，卖出。经典趋势跟踪策略。",
  },
  {
    keywords: ["突破", "均线", "价格", "上穿"],
    name: "价格突破均线策略",
    build: () => ({
      name: "价格突破均线策略",
      description: "价格上穿20日均线买入，下穿卖出",
      natural_language: "",
      entry_conditions: [
        {
          indicator: "PRICE",
          params: {},
          operator: "cross_above",
          target: { kind: "indicator", indicator: "SMA", params: { period: 20 } },
        },
      ],
      exit_conditions: [
        {
          indicator: "PRICE",
          params: {},
          operator: "cross_below",
          target: { kind: "indicator", indicator: "SMA", params: { period: 20 } },
        },
      ],
      entry_logic: "AND",
      exit_logic: "AND",
      position_size: 0.95,
      stop_loss: 0.05,
      take_profit: 0.15,
      is_public: false,
      source: "template",
    }),
    explanation: "价格上穿20日简单移动均线视为突破买入信号，下穿视为跌破卖出信号。简单直观的趋势跟踪策略。",
  },
];

/** 获取所有降级模板（供策略模板页面展示） */
export function getTemplateStrategies() {
  return FALLBACK_TEMPLATES.map((t) => {
    const s = t.build();
    return { ...s, ai_explanation: t.explanation };
  });
}
