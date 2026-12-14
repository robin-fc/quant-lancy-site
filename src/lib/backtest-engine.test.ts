import { test } from "node:test";
import assert from "node:assert/strict";
import { runBacktest } from "./backtest-engine";
import { demoKlines, parseOHLCV, validateKlines, validateStrategy, RESEARCH_TEMPLATES } from "./research";
import { RSI } from "./indicators";
import { modelEndpoint } from "./user-model";
import { readRuns, restoreRun, saveRun, RUNS_KEY } from "./research-run";
import type { BacktestConfig, Kline } from "../types";
import type { ResearchStrategy } from "./research";
const step = 86400000;
const bars = (prices: number[]): Kline[] => prices.map((close, i) => ({ openTime: Date.UTC(2024, 0, 1) + i * step, closeTime: Date.UTC(2024, 0, 1) + (i + 1) * step - 1, open: close, high: close, low: close, close, volume: 1 }));
const strategy: ResearchStrategy = { name: "测试", entry_logic: "AND", exit_logic: "AND", position_size: 1, entry_conditions: [{ indicator: "PRICE", params: {}, operator: "greater_than", target: { kind: "value", value: 0 } }], exit_conditions: [{ indicator: "PRICE", params: {}, operator: "less_than", target: { kind: "value", value: 0 } }] };
const config: BacktestConfig = { strategyId: "local", symbol: "LOCAL", interval: "1d", startTime: Date.UTC(2024, 0, 1), endTime: Date.UTC(2024, 0, 5), initialCapital: 1000, feeRate: 0, slippageRate: 0 };
const near = (a: number, b: number) => assert.ok(Math.abs(a - b) < 1e-8, `${a} != ${b}`);
test("刷新后直接保存保留旧回测；损坏记录不会被覆盖", () => {
  const data = bars([100, 100, 110]);
  const old = { id: "old", name: strategy.name, source: "测试数据", strategy, data, result: runBacktest(strategy, data, config) };
  let stored = JSON.stringify([old]);
  const storage = { getItem: (key: string) => { assert.equal(key, RUNS_KEY); return stored; }, setItem: (_key: string, value: string) => { stored = value; } };
  saveRun(storage, { ...old, id: "new" });
  assert.deepEqual(readRuns(storage).map(item => item.id), ["new", "old"]);
  stored = "broken";
  assert.throws(() => saveRun(storage, old));
  assert.equal(stored, "broken");
});
test("恢复回测只保留公开字段并重新计算，不沿用文件扩展配置", () => {
  const data = bars([100, 100, 110]);
  const item = { id: "import", name: { invalid: true }, source: "测试数据", strategy, data, apiKey: "sensitive", result: { config: { ...config, apiKey: "sensitive" } } };
  const restored = restoreRun(item);
  assert.equal(restored.name, strategy.name);
  assert.ok(!JSON.stringify(restored).includes("sensitive"));
  assert.equal(restored.result.trades.length, 1);
});
test("信号下一根开盘成交，最后一根不新开仓", () => {
  const s = structuredClone(strategy); s.entry_conditions[0].target = { kind: "value", value: 110 };
  const data = bars([100, 150, 90, 100]); data[2].open = 80; data[2].low = 80;
  const r = runBacktest(s, data, config);
  assert.equal(r.trades[0].entryTime, data[2].openTime); assert.equal(r.trades[0].entryPrice, 80);
  const noFill = runBacktest(s, data.slice(0, 3), config); assert.equal(noFill.trades.length, 0);
});
test("买入预算含费用，双边滑点与末次卖出费用计入权益和净盈亏", () => {
  const r = runBacktest(strategy, bars([100, 100, 100]), { ...config, feeRate: 0.01, slippageRate: 0.02 });
  // Budget 1000 / (102 * 1.01) units, liquidated at 98 with 1% sell fee.
  const expected = 1000 / (102 * 1.01) * 98 * 0.99;
  near(r.equityCurve.at(-1)!.equity, expected); near(r.trades[0].pnl, expected - 1000);
  near(r.metrics.totalReturn, expected / 1000 - 1); near(r.metrics.maxDrawdown, 1 - expected / 1000);
  assert.equal(r.trades[0].reason, "end");
});
test("按持仓收盘估值并从权益峰值计算最大回撤", () => {
  const d = bars([100, 200, 100, 150]); d[1].open = 100; d[1].low = 100;
  const r = runBacktest(strategy, d, config);
  near(r.equityCurve[1].equity, 2000); near(r.metrics.maxDrawdown, 0.5); near(r.metrics.totalReturn, 0.5);
});
test("跳空止损按更差开盘成交，同根不重新开仓", () => {
  const r = runBacktest({ ...strategy, stop_loss: 0.1 }, bars([100, 100, 70, 75]), config);
  assert.equal(r.trades.length, 1); assert.equal(r.trades[0].reason, "stop_loss"); assert.equal(r.trades[0].exitPrice, 70);
});
test("同根止盈止损均触发时优先止损", () => {
  const d = bars([100, 100, 100]); d[1].high = 120; d[1].low = 80;
  const r = runBacktest({ ...strategy, stop_loss: 0.1, take_profit: 0.1 }, d, config);
  assert.equal(r.trades[0].exitPrice, 90); assert.equal(r.trades[0].reason, "stop_loss");
});
test("未来价格改变不影响此前权益和成交", () => {
  const original = bars([100, 100, 110, 120, 130]); const changed = structuredClone(original); changed[4] = { ...changed[4], open: 500, high: 500, low: 500, close: 500 };
  assert.deepEqual(runBacktest(strategy, original, config).equityCurve.slice(0, 4), runBacktest(strategy, changed, config).equityCurve.slice(0, 4));
});
test("零交易与平局不伪造胜率，平价 RSI 为 50", () => {
  const s = structuredClone(strategy); s.entry_conditions[0].target = { kind: "value", value: 9999 };
  const r = runBacktest(s, bars([100, 100, 100]), config);
  assert.equal(r.metrics.totalTrades, 0); assert.equal(r.metrics.winRate, 0); assert.equal(r.metrics.totalReturn, 0);
  assert.equal(RSI(Array(20).fill(100), 14).at(-1), 50);
});
test("重复、无序、周期缺口、不合法 OHLCV、未来 K 线均拒绝", () => {
  const d = bars([100, 100, 100]);
  assert.throws(() => validateKlines([d[0], d[0], d[2]], "1d"), /重复/);
  assert.throws(() => validateKlines([...d].reverse(), "1d"), /无序/);
  assert.throws(() => validateKlines([d[0], d[2], { ...d[2], openTime: d[2].openTime + step, closeTime: d[2].closeTime + step }], "1d"), /缺口/);
  assert.throws(() => validateKlines([d[0], { ...d[1], high: 1 }, d[2]], "1d"), /OHLCV/);
  assert.throws(() => validateKlines([d[0], d[1], { ...d[2], openTime: Date.now() + step, closeTime: Date.now() + 2 * step - 1 }], "1d"), /时间错误/);
});
test("CSV 接受明确 UTC，拒绝无时区、空值与短预热", () => {
  const csv = "openTime,open,high,low,close,volume\n2024-01-01T00:00:00Z,100,100,100,100,0\n2024-01-02T00:00:00Z,100,100,100,100,1\n2024-01-03T00:00:00Z,100,100,100,100,1";
  const d = parseOHLCV(csv, "1d"); assert.equal(d.length, 3); assert.equal(d[0].volume, 0);
  assert.throws(() => parseOHLCV(csv.replaceAll("Z", ""), "1d"), /时区/);
  assert.throws(() => parseOHLCV(csv.replace(",0\n", ",\n"), "1d"), /缺少/);
  assert.throws(() => runBacktest(RESEARCH_TEMPLATES[0], d, config), /预热/);
  assert.throws(() => runBacktest(strategy, d, { ...config, initialCapital: 0 }), /本金/);
  assert.throws(() => runBacktest(strategy, d, { ...config, feeRate: -1 }), /手续费/);
});
test("策略拒绝未知指标与非整数周期；模型地址禁止明文、内网与带凭据 URL", () => {
  const s = structuredClone(RESEARCH_TEMPLATES[0]); s.entry_conditions[0].params.period = 1.5;
  assert.throws(() => validateStrategy(s), /整数/);
  const cfg = { provider: "test", baseUrl: "https://example.com/v1", model: "model", apiKey: "validation-only" };
  assert.equal(modelEndpoint(cfg), "https://example.com/v1/chat/completions");
  for (const baseUrl of ["http://example.com", "https://127.0.0.1", "https://192.168.1.1", "https://localhost", "https://a:b@example.com", "https://example.com?key=secret"]) assert.throws(() => modelEndpoint({ ...cfg, baseUrl }));
});
test("OHLCV 不将布尔值、数组或十六进制字符串当成价格，CSV 拒绝重复头及列数不齐", () => {
  for (const invalid of [true, false, [], [100], {}, "0x64", " "]) {
    const input = bars([100, 100, 100]).map((bar, i) => ({ ...bar, open: i === 1 ? invalid : bar.open }));
    assert.throws(() => parseOHLCV(JSON.stringify(input), "1d"));
  }
  assert.throws(() => parseOHLCV("openTime,open,high,low,close,volume,open\n1,1,1,1,1,1,1", "1d"), /表头/);
  assert.throws(() => parseOHLCV("openTime,open,high,low,close,volume\n1,1,1,1,1,1,extra", "1d"), /列数/);
});
test("逐层重建策略，仅保留受支持条件字段，所有演示周期均为已收盘数据", () => {
  const raw = JSON.parse(JSON.stringify(RESEARCH_TEMPLATES[0]));
  raw.apiKey = "exclude-me"; raw.entry_conditions[0].apiKey = "exclude-me"; raw.entry_conditions[0].target.metadata = { secret: "exclude-me" };
  const clean = validateStrategy(raw);
  assert.equal(JSON.stringify(clean).includes("exclude-me"), false);
  raw.entry_conditions[0].params.period = 99;
  assert.equal(clean.entry_conditions[0].params.period, 10);
  for (const interval of ["15m", "1h", "4h", "1d", "1w"] as const) assert.equal(validateKlines(demoKlines(interval), interval).length, 240);
});
test("导出指标不伪造无亏损收益因子，极端年化使用 null 而不输出 Infinity", () => {
  const r = runBacktest(strategy, bars([1, 1, 1e20]), config);
  assert.equal(r.metrics.profitFactor, null);
  assert.equal(r.metrics.annualizedReturn, null);
  assert.equal(JSON.stringify(r.metrics).includes("Infinity"), false);
});
