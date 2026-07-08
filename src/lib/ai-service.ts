/**
 * AI 策略生成服务
 * 将自然语言策略描述转换为结构化策略定义
 * 兼容 OpenAI 格式 API，无 Key 或失败时降级为模板匹配
 */
import type {
  GenerateStrategyRequest,
  GenerateStrategyResponse,
  Strategy,
  StrategyCondition,
  IndicatorType,
  Operator,
  ConditionTarget,
  LogicGate,
} from "@/types";

const SYSTEM_PROMPT = `你是一个加密货币量化策略工程师。用户会用自然语言描述交易策略，你需要将其转换为结构化的 JSON 策略定义。

可用指标类型（indicator 字段）：
- PRICE: 收盘价（无参数）
- SMA: 简单移动均线（params: { period }）
- EMA: 指数移动均线（params: { period }）
- RSI: 相对强弱指标（params: { period }）
- MACD: MACD线（params: { fast, slow, signal }）
- MACD_SIGNAL: MACD信号线（params: { fast, slow, signal }）
- MACD_HIST: MACD柱状图（params: { fast, slow, signal }）
- BOLL_UPPER: 布林带上轨（params: { period, stdDev }）
- BOLL_MIDDLE: 布林带中轨（params: { period, stdDev }）
- BOLL_LOWER: 布林带下轨（params: { period, stdDev }）
- VOLUME: 成交量（无参数）

操作符（operator 字段）：
- cross_above: 上穿（从下方穿越到上方，用于金叉）
- cross_below: 下穿（从上方穿越到下方，用于死叉）
- greater_than: 大于
- less_than: 小于

条件目标（target 字段）：
- 固定数值: { "kind": "value", "value": 30 }
- 另一指标: { "kind": "indicator", "indicator": "SMA", "params": { "period": 20 } }

条件结构（StrategyCondition）：
{ "indicator": "RSI", "params": {"period":14}, "operator": "less_than", "target": {"kind":"value","value":30} }

输出必须是合法 JSON，格式如下：
{
  "name": "策略名称（简短中文）",
  "description": "策略逻辑的一句话描述",
  "entry_conditions": [StrategyCondition],
  "exit_conditions": [StrategyCondition],
  "entry_logic": "AND",
  "exit_logic": "AND",
  "position_size": 0.95,
  "stop_loss": 0.05,
  "take_profit": 0.15,
  "ai_explanation": "对该策略的详细解释（中文，2-3句）"
}

规则：
1. position_size 取值 0~1，默认 0.95
2. stop_loss / take_profit 取值 0~1（如 0.05 表示 5%），若用户未提及可不设或用合理默认
3. entry_logic / exit_logic 为 "AND" 或 "OR"
4. 只输出 JSON，不要 markdown 代码块，不要其他文字`;

/** 带超时的 AI 调用（兼容 OpenAI chat/completions 格式） */
async function callAI(prompt: string, timeoutMs = 8000): Promise<string> {
  const apiKey = process.env.AGNES_API_KEY;
  const baseUrl = process.env.AGNES_BASE_URL || "https://api.agnes.ai/v1";
  const model = process.env.AGNES_MODEL || "agnes-2.0-flash";

  if (!apiKey) throw new Error("AGNES_API_KEY 未配置");

  const controller = new AbortController();
  const timer = setTimeout(() => controller.abort(), timeoutMs);
  try {
    const res = await fetch(`${baseUrl}/chat/completions`, {
      method: "POST",
      headers: {
        "Content-Type": "application/json",
        Authorization: `Bearer ${apiKey}`,
      },
      body: JSON.stringify({
        model,
        messages: [
          { role: "system", content: SYSTEM_PROMPT },
          { role: "user", content: prompt },
        ],
        temperature: 0.3,
        response_format: { type: "json_object" },
      }),
      signal: controller.signal,
    });
    if (!res.ok) {
      const text = await res.text();
      throw new Error(`AI API ${res.status}: ${text.slice(0, 200)}`);
    }
    const data = await res.json();
    return data.choices?.[0]?.message?.content || "";
  } finally {
    clearTimeout(timer);
  }
}

/** 校验并清理 AI 返回的策略 */
function sanitizeStrategy(raw: any): Omit<Strategy, "id" | "user_id" | "created_at" | "updated_at"> {
  const validIndicators: IndicatorType[] = [
    "PRICE", "SMA", "EMA", "RSI", "MACD", "MACD_SIGNAL", "MACD_HIST",
    "BOLL_UPPER", "BOLL_MIDDLE", "BOLL_LOWER", "VOLUME",
  ];
  const validOperators: Operator[] = ["cross_above", "cross_below", "greater_than", "less_than"];

  function parseCondition(c: any): StrategyCondition | null {
    if (!c || typeof c !== "object") return null;
    const indicator = validIndicators.includes(c.indicator) ? c.indicator : "PRICE";
    const operator = validOperators.includes(c.operator) ? c.operator : "greater_than";
    const params: Record<string, number> = {};
    if (c.params && typeof c.params === "object") {
      for (const [k, v] of Object.entries(c.params)) {
        const num = Number(v);
        if (isFinite(num) && num > 0) params[k] = num;
      }
    }
    let target: ConditionTarget;
    if (c.target?.kind === "indicator" && c.target.indicator) {
      const tParams: Record<string, number> = {};
      if (c.target.params && typeof c.target.params === "object") {
        for (const [k, v] of Object.entries(c.target.params)) {
          const num = Number(v);
          if (isFinite(num) && num > 0) tParams[k] = num;
        }
      }
      target = {
        kind: "indicator",
        indicator: validIndicators.includes(c.target.indicator) ? c.target.indicator : "PRICE",
        params: tParams,
      };
    } else {
      target = { kind: "value", value: Number(c.target?.value) || 0 };
    }
    return { indicator, params, operator, target };
  }

  const entry_conditions = Array.isArray(raw.entry_conditions)
    ? raw.entry_conditions.map(parseCondition).filter(Boolean) as StrategyCondition[]
    : [];
  const exit_conditions = Array.isArray(raw.exit_conditions)
    ? raw.exit_conditions.map(parseCondition).filter(Boolean) as StrategyCondition[]
    : [];

  const entry_logic: LogicGate = raw.entry_logic === "OR" ? "OR" : "AND";
  const exit_logic: LogicGate = raw.exit_logic === "OR" ? "OR" : "AND";

  return {
    name: String(raw.name || "AI 生成策略").slice(0, 50),
    description: String(raw.description || "").slice(0, 200),
    natural_language: "",
    entry_conditions,
    exit_conditions,
    entry_logic,
    exit_logic,
    position_size: Math.min(1, Math.max(0.01, Number(raw.position_size) || 0.95)),
    stop_loss: raw.stop_loss ? Math.min(0.5, Math.max(0.01, Number(raw.stop_loss))) : undefined,
    take_profit: raw.take_profit ? Math.min(2, Math.max(0.01, Number(raw.take_profit))) : undefined,
    is_public: false,
    source: "ai",
  };
}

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

/** 降级生成：根据关键词匹配模板 */
function generateFallback(prompt: string): { strategy: Omit<Strategy, "id" | "user_id" | "created_at" | "updated_at">; explanation: string } {
  const lower = prompt.toLowerCase();
  let bestMatch = FALLBACK_TEMPLATES[0];
  let bestScore = 0;

  for (const tpl of FALLBACK_TEMPLATES) {
    let score = 0;
    for (const kw of tpl.keywords) {
      if (lower.includes(kw.toLowerCase())) score += 1;
    }
    if (score > bestScore) {
      bestScore = score;
      bestMatch = tpl;
    }
  }

  // 无匹配则默认用双均线
  if (bestScore === 0) bestMatch = FALLBACK_TEMPLATES[0];

  const strategy = bestMatch.build();
  strategy.natural_language = prompt;
  return { strategy, explanation: bestMatch.explanation };
}

/**
 * 主入口：根据自然语言生成策略
 */
export async function generateStrategy(
  req: GenerateStrategyRequest
): Promise<GenerateStrategyResponse> {
  const { prompt } = req;
  const warnings: string[] = [];

  // 尝试 AI 生成
  try {
    const content = await callAI(prompt);
    // 提取 JSON（兼容可能的 markdown 代码块）
    const jsonStr = content.replace(/```json\s*/g, "").replace(/```\s*/g, "").trim();
    const parsed = JSON.parse(jsonStr);
    const strategy = sanitizeStrategy(parsed);
    strategy.natural_language = prompt;

    if (strategy.entry_conditions.length === 0) {
      warnings.push("AI 生成的入场条件为空，建议检查策略描述");
    }

    return {
      strategy,
      ai_explanation: String(parsed.ai_explanation || ""),
      warnings,
      fallback: false,
    };
  } catch (e) {
    // 降级
    warnings.push(`AI 生成失败，已使用模板降级：${e instanceof Error ? e.message : "未知错误"}`);
    const { strategy, explanation } = generateFallback(prompt);
    return {
      strategy,
      ai_explanation: explanation,
      warnings,
      fallback: true,
    };
  }
}

/** 获取所有降级模板（供策略模板页面展示） */
export function getTemplateStrategies() {
  return FALLBACK_TEMPLATES.map((t) => {
    const s = t.build();
    return { ...s, ai_explanation: t.explanation };
  });
}
