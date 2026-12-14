"use client";

import { useEffect, useRef, useState } from "react";
import { runBacktest } from "@/lib/backtest-engine";
import { demoKlines, INTERVALS, parseOHLCV, RESEARCH_TEMPLATES, validateKlines, validateStrategy } from "@/lib/research";
import type { ResearchStrategy } from "@/lib/research";
import { requestStrategy } from "@/lib/user-model";
import type { ModelSettings } from "@/lib/user-model";
import type { Kline, KlineInterval } from "@/types";
import { readRuns, restoreRun, saveRun, type ResearchRun as Run } from "@/lib/research-run";
import { StrategyConditionView } from "@/components/strategy-condition-view";

const percent = (v: number) => `${(v * 100).toFixed(2)}%`;
const money = (v: number) => v.toLocaleString("zh-CN", { minimumFractionDigits: 2, maximumFractionDigits: 2 });
const utc = (v: number) => new Date(v).toISOString().replace("T", " ").slice(0, 16);
const stringify = (v: unknown) => JSON.stringify(v, null, 2);
function download(name: string, content: string, type = "application/json") {
  const url = URL.createObjectURL(new Blob([content], { type }));
  const a = document.createElement("a"); a.href = url; a.download = name; a.click(); setTimeout(() => URL.revokeObjectURL(url), 1000);
}

export function ResearchWorkbench() {
  const [rule, setRule] = useState(stringify(RESEARCH_TEMPLATES[0]));
  const [interval, setInterval] = useState<KlineInterval>("1d");
  const [data, setData] = useState<Kline[]>([]);
  const [source, setSource] = useState("尚未加载数据");
  const [symbol, setSymbol] = useState("BTCUSDT");
  const [start, setStart] = useState("2024-01-01");
  const [end, setEnd] = useState("2024-08-27");
  const [capital, setCapital] = useState("10000");
  const [fee, setFee] = useState("0.1");
  const [slippage, setSlippage] = useState("0.05");
  const [run, setRun] = useState<Run | null>(null);
  const [saved, setSaved] = useState<Run[]>([]);
  const [message, setMessage] = useState("先选择规则，再加载数据。所有基础操作均在本地完成。");
  const [error, setError] = useState("");
  const [busy, setBusy] = useState("");
  const [prompt, setPrompt] = useState("");
  const [settings, setSettings] = useState<ModelSettings>({ provider: "", baseUrl: "", model: "", apiKey: "" });
  const controller = useRef<AbortController | null>(null);
  useEffect(() => () => controller.current?.abort(), []);
  const [page, setPage] = useState(0);
  const fail = (e: unknown) => { setError(e instanceof SyntaxError ? "策略 JSON 格式无效，请检查引号、逗号与括号。" : e instanceof Error ? e.message : "操作失败，请重试"); };
  const clearStatus = () => { setError(""); setMessage(""); };
  const setBars = (bars: Kline[], label: string) => { validateKlines(bars, interval); setData(bars); setSource(label); setMessage(`已检查 ${bars.length} 根已收盘 K 线；旧结果保留原始快照，重新运行以应用新数据。`); };

  async function loadHistory() {
    clearStatus();
    if (!/^[A-Z0-9]{5,20}$/.test(symbol)) return setError("交易对只能包含 5–20 位大写字母或数字，如 BTCUSDT");
    const startTime = Date.parse(`${start}T00:00:00Z`);
    const endTime = Date.parse(`${end}T23:59:59.999Z`);
    if (!Number.isFinite(startTime) || !Number.isFinite(endTime) || startTime >= endTime || (endTime - startTime) / INTERVALS[interval] > 20000) return setError("请设置有效 UTC 日期范围，最多 20000 根 K 线");
    const abort = new AbortController(); controller.current = abort; setBusy("正在获取 Binance 历史数据…");
    try {
      const response = await fetch(`/api/crypto/klines/${symbol}?${new URLSearchParams({ interval, startTime: String(startTime), endTime: String(endTime) })}`, { signal: abort.signal });
      const payload = await response.json();
      if (!response.ok) throw new Error(payload.error || "历史数据加载失败，可导入本地 OHLCV 后重试");
      setBars(payload.klines, `Binance 历史 · ${symbol}`);
    } catch { if (!abort.signal.aborted) setError("Binance 历史数据不可用或数据不完整。请检查网络后重试，或导入本地 OHLCV；未替换现有数据。"); }
    finally { controller.current = null; setBusy(""); }
  }
  async function importData(file?: File) {
    if (!file) return; clearStatus();
    try { if (file.size > 8000000) throw new Error("文件不得超过 8 MB"); setBars(parseOHLCV(await file.text(), interval), `用户导入 · ${file.name}`); } catch (e) { fail(e); }
  }
  function execute() {
    clearStatus();
    try {
      if (![capital, fee, slippage].every(v => v.trim())) throw new Error("请填写本金、手续费与滑点，允许成本为 0");
      const strategy = validateStrategy(JSON.parse(rule));
      const result = runBacktest(strategy, data, { strategyId: "local", symbol: source.match(/Binance 历史 · ([A-Z0-9]+)/)?.[1] ?? "LOCAL", interval, startTime: data[0]?.openTime, endTime: data[data.length - 1]?.closeTime, initialCapital: Number(capital), feeRate: Number(fee) / 100, slippageRate: Number(slippage) / 100 });
      setRun({ id: crypto.randomUUID(), name: strategy.name, source, strategy, data: [...data], result }); setPage(0);
      setMessage(`回测完成：${result.trades.length} 笔已平仓交易。结果已冻结输入快照，可导出复现。`);
    } catch (e) { fail(e); }
  }
  async function generate() {
    clearStatus();
    const abort = new AbortController(); controller.current = abort;
    const timeout = setTimeout(() => abort.abort(), 45000);
    setBusy("正在解析策略（最多 45 秒）…");
    try { const strategy = await requestStrategy(settings, prompt, abort.signal); setRule(stringify(strategy)); setMessage("模型已返回待检查规则。请检查条件及仓位后运行回测；这不是收益保证。"); }
    catch (e) { if (abort.signal.aborted) setMessage("解析已取消或超时，当前规则保留。"); else setError(e instanceof Error && !/fetch|network|JSON/i.test(e.message) ? e.message : "模型连接失败，请检查 Base URL、跨域授权与网络；当前规则保留。"); }
    finally { clearTimeout(timeout); controller.current = null; setBusy(""); }
  }
  function save() {
    if (!run) return;
    try { setSaved(saveRun(localStorage, run)); setMessage("已保存在当前浏览器，最多 4 次。导出 JSON 可在清理浏览器前备份。"); }
    catch { setError("保存失败：浏览器存储不足、不可用或旧记录损坏；未覆盖旧记录，请先导出 JSON 备份。"); }
  }
  function restore() {
    clearStatus();
    try {
      const records = readRuns(localStorage);
      setSaved(records); setMessage(records.length ? "已恢复并重新计算本地记录，可在比较区打开。" : "当前浏览器还没有保存记录。");
    } catch { setError("保存记录损坏，未载入。可清除记录后重新运行。"); }
  }
  async function importRun(file?: File) {
    if (!file) return; clearStatus();
    try {
      if (file.size > 8000000) throw new Error("文件不得超过 8 MB");
      const item = restoreRun(JSON.parse(await file.text())); const strategy = item.strategy; const cfg = item.result.config;
      const bars = item.data; const result = item.result;
      setRule(stringify(strategy)); setInterval(cfg.interval); setData(bars); setSource(`恢复快照 · ${String(item.source).slice(0, 100)}`); setCapital(String(cfg.initialCapital)); setFee(String(cfg.feeRate * 100)); setSlippage(String((cfg.slippageRate ?? 0) * 100));
      setRun({ ...item, id: crypto.randomUUID(), strategy, data: bars, result }); setPage(0); setMessage("已导入并重新计算完整快照，结果未使用文件中的旧指标。");
    } catch { setError("快照格式或数据无效，未恢复。请选择本工具导出的完整 JSON。"); }
  }
  const m = run?.result.metrics;
  const equity = run?.result.equityCurve ?? [];
  const min = equity.length ? Math.min(run!.result.config.initialCapital, ...equity.map(x => x.equity)) : 0;
  const max = equity.length ? Math.max(run!.result.config.initialCapital, ...equity.map(x => x.equity)) : 1;
  const points = equity.map((p, i) => `${20 + i / Math.max(1, equity.length - 1) * 760},${180 - (p.equity - min) / (max - min || 1) * 150}`).join(" ");
  let preview: ResearchStrategy | null = null;
  try { preview = validateStrategy(JSON.parse(rule)); } catch { /* Invalid drafts remain editable. */ }
  return <div className="workbench">
    <div className="workspace-heading"><div><span className="eyebrow">RESEARCH WORKSPACE / 现货 · 单向做多</span><h1>先检验假设，再讨论策略。</h1><p>把规则、数据与成本放在同一份可复现的研究记录里。无需帐号，无实盘下单。</p></div><a href="/guide" className="text-link">阅读回测方法 →</a></div>
    <div className="workflow" aria-label="研究步骤"><span>01 定义规则</span><span>02 检查数据</span><span>03 回测与比较</span><span className="local-badge">浏览器本地计算</span></div>
    <div className="status-region" aria-live="polite">{busy && <div className="notice">{busy} <button onClick={() => { controller.current?.abort(); setMessage("请求已取消，原数据保留。"); }}>取消请求</button></div>}{error && <div className="error" role="alert">{error}</div>}{message && <div className="notice">{message}</div>}</div>
    <div className="research-grid">
      <section className="panel rules-panel"><div className="panel-title"><span className="step">01</span><h2>策略规则</h2></div>
        <label>从模板开始<select disabled={!!busy} defaultValue="0" onChange={e => { setRule(stringify(RESEARCH_TEMPLATES[Number(e.target.value)])); clearStatus(); setMessage("已载入模板，可编辑规则。模板不代表 AI 生成。"); }}>{RESEARCH_TEMPLATES.map((t, i) => <option key={t.name} value={i}>{t.name}</option>)}</select></label>
        <div className="inline-actions"><button onClick={() => { clearStatus(); try { const value = validateStrategy(JSON.parse(rule)); setRule(stringify(value)); setMessage("规则校验通过：指标、参数、条件和仓位均有效。"); } catch (e) { fail(e); } }}>校验规则</button><a className="text-link" href="/guide#rules">字段说明</a></div>
        {preview && <div className="rule-preview"><h3>入场 · {preview.entry_logic === "AND" ? "全部满足" : "任一满足"}</h3><StrategyConditionView conditions={preview.entry_conditions} logic={preview.entry_logic} /><h3>出场 · {preview.exit_logic === "AND" ? "全部满足" : "任一满足"}</h3><StrategyConditionView conditions={preview.exit_conditions} logic={preview.exit_logic} /><p className="hint">仓位 {percent(preview.position_size)} · 止损 {preview.stop_loss ? percent(preview.stop_loss) : "未设置"} · 止盈 {preview.take_profit ? percent(preview.take_profit) : "未设置"}</p></div>}
        <label>可编辑策略 JSON<textarea className="code-editor" spellCheck={false} value={rule} onChange={e => setRule(e.target.value)} aria-describedby="rule-help" /></label><p id="rule-help" className="hint">条件按收盘计算，下一根开盘成交。仓位 0–1，可用 AND / OR 组合指标。</p>
        <details><summary>自然语言解析（可选模型）</summary><p className="hint">仅支持 OpenAI Chat Completions 协议，浏览器直连公开 HTTPS 服务，需服务商允许 CORS。仅发送策略描述；API Key 仅存内存。当前不支持本地模型。</p>{([ ["provider", "服务商名称"], ["baseUrl", "Base URL（包含 /v1）"], ["model", "模型名称"], ["apiKey", "API Key（仅本次页面）"] ] as const).map(([key, label]) => <label key={key}>{label}<input autoComplete="off" type={key === "apiKey" ? "password" : "text"} value={settings[key]} onChange={e => setSettings({ ...settings, [key]: e.target.value })} /></label>)}<label>策略描述<textarea value={prompt} maxLength={4000} onChange={e => setPrompt(e.target.value)} placeholder="例如 RSI 14 低于 30 买入，高于 70 卖出，仓位 50%" /></label><div className="inline-actions"><button disabled={!!busy} onClick={generate}>解析为待检查规则</button><button onClick={() => { controller.current?.abort(); setSettings({ provider: "", baseUrl: "", model: "", apiKey: "" }); setMessage("模型配置与密钥已清除。"); }}>清除配置</button></div></details>
      </section>
      <section className="panel data-panel"><div className="panel-title"><span className="step">02</span><h2>数据与执行</h2></div>
        <label>K 线周期<select value={interval} disabled={!!busy} onChange={e => { setInterval(e.target.value as KlineInterval); setData([]); setSource("周期已变更，请重新加载数据"); }}>{Object.keys(INTERVALS).map(i => <option key={i}>{i}</option>)}</select></label>
        <div className="data-state"><span className="eyebrow">当前数据</span><strong>{source}</strong><p>{data.length ? `${data.length} 根 · UTC ${utc(data[0].openTime)} 至 ${utc(data[data.length - 1].closeTime)}` : "选择演示、导入合法 OHLCV 或获取真实历史。"}</p></div>
        <button className="wide" disabled={!!busy} onClick={() => { clearStatus(); setBars(demoKlines(interval), "演示 · 合成价格（非真实行情）"); }}>加载演示数据 · 240 根</button>
        <label className="file-label">导入本地 OHLCV（CSV / JSON）<input disabled={!!busy} type="file" accept=".csv,.json" onChange={e => { void importData(e.target.files?.[0]); e.target.value = ""; }} /></label>
        <button className="text-button" onClick={() => download("ohlcv-format.csv", "openTime,open,high,low,close,volume\n2024-01-01T00:00:00Z,100,103,99,102,25\n2024-01-02T00:00:00Z,102,104,100,103,30\n2024-01-03T00:00:00Z,103,105,101,104,40", "text/csv")}>下载 CSV 格式样本（3 根日线）</button>
        <details><summary>Binance 真实历史</summary><label>交易对<input value={symbol} onChange={e => { setSymbol(e.target.value.toUpperCase()); }} /></label><div className="field-pair"><label>开始（UTC）<input type="date" value={start} onChange={e => setStart(e.target.value)} /></label><label>结束（UTC）<input type="date" value={end} onChange={e => setEnd(e.target.value)} /></label></div><button disabled={!!busy} onClick={loadHistory}>获取历史 / 重试</button><p className="hint">公开接口受网络与区域限制。失败时可导入本地文件；不会用演示价格替代。最多 20000 根，仅使用已收盘 K 线。</p></details>
        <div className="divider" /><label>初始本金（报价币）<input type="number" min="1" value={capital} onChange={e => setCapital(e.target.value)} /></label><div className="field-pair"><label>单边手续费 %<input type="number" min="0" max="10" step="0.01" value={fee} onChange={e => setFee(e.target.value)} /></label><label>单边滑点 %<input type="number" min="0" max="10" step="0.01" value={slippage} onChange={e => setSlippage(e.target.value)} /></label></div><p className="hint">手续费买卖双边收取；买入向上、卖出向下滑点。末根收盘强平。无杠杆、资金费率与实盘撮合。</p><button className="primary wide" disabled={!!busy} onClick={execute}>运行本地回测 →</button>
      </section>
      <section className="panel result-panel"><div className="panel-title"><span className="step">03</span><h2>研究结果</h2><span className="subtle">{run ? "输入快照" : "等待运行"}</span></div>
        {!run || !m ? <div className="empty-state"><svg width="120" height="60" viewBox="0 0 120 60" aria-hidden="true"><path d="M0 55H120M5 50L30 34L50 40L75 17L95 23L115 5" fill="none" stroke="currentColor" strokeWidth="2" /></svg><h3>让数据给出答案</h3><p>载入模板与演示数据即可体验完整流程。<br />在运行前，不展示假收益或预设胜率。</p><ol><li>检查入场与出场规则</li><li>加载数据并设置交易成本</li><li>运行后保存并比较研究记录</li></ol></div> : <>
          <div className="result-heading"><h3>{run.name}</h3><span className="data-tag">{run.source}</span><p className="hint">{run.result.klineCount} 根 / {run.result.config.interval} · 本金 {money(run.result.config.initialCapital)} · 单边费率 {percent(run.result.config.feeRate)} · 滑点 {percent(run.result.config.slippageRate ?? 0)}</p></div>
          <div className="metrics">{[["净收益率", percent(m.totalReturn)], ["最大回撤", percent(m.maxDrawdown)], ["平仓交易", String(m.totalTrades)], ["胜率", m.totalTrades ? percent(m.winRate) : "—"]].map(([label, v]) => <div key={label}><span>{label}</span><strong>{v}</strong></div>)}</div>
          <div className="curve-heading"><h3>权益曲线</h3><span>末值 {money(equity[equity.length - 1].equity)}</span></div><div className="equity-chart"><svg viewBox="0 0 800 210" role="img" aria-label={`权益曲线：初始 ${run.result.config.initialCapital}，最终 ${equity[equity.length - 1].equity.toFixed(2)}`}><path d="M20 30H780 M20 105H780 M20 180H780" stroke="var(--border)" fill="none" /><polyline points={points} fill="none" stroke="var(--primary)" strokeWidth="2.5" /><text x="20" y="204">{utc(equity[0].time).slice(0, 10)}</text><text x="650" y="204">{utc(equity[equity.length - 1].time).slice(0, 10)}</text></svg></div><p className="hint">按每根收盘估值，含末根强平成本。年化收益 {m.annualizedReturn !== null && Number.isFinite(m.annualizedReturn) ? percent(m.annualizedReturn) : "不适用"}；夏普 {m.sharpeRatio.toFixed(2)}（零无风险利率）。短样本与演示数据不支持投资结论。</p>
          <div className="inline-actions"><button onClick={save}>保存并比较</button><button onClick={() => download("quant-research.json", stringify({ version: 1, ...run }))}>导出完整 JSON</button><button onClick={() => { const rows = run.result.trades.map(t => [new Date(t.entryTime).toISOString(), t.entryPrice, new Date(t.exitTime).toISOString(), t.exitPrice, t.quantity, t.pnl, t.pnlPercent, t.reason, t.holdBars].join(",")); download("quant-trades.csv", "entryTimeUTC,entryPrice,exitTimeUTC,exitPrice,quantity,netPnl,pnlRatio,reason,holdBars\n" + rows.join("\n"), "text/csv"); }}>导出交易 CSV</button><button onClick={() => download("quant-equity.csv", "timeUTC,equity,drawdown\n" + equity.map(p => `${new Date(p.time).toISOString()},${p.equity},${p.drawdown}`).join("\n"), "text/csv")}>导出权益 CSV</button></div>
          <h3 className="section-subtitle">交易明细 <span className="subtle">时间均为 UTC</span></h3>{run.result.trades.length ? <><div className="table-scroll"><table><thead><tr><th>入场 / 离场</th><th>成交价格</th><th>净盈亏</th><th>原因</th></tr></thead><tbody>{run.result.trades.slice(page * 8, page * 8 + 8).map((t, i) => <tr key={i}><td>{utc(t.entryTime)}<br /><span>{utc(t.exitTime)}</span></td><td>{money(t.entryPrice)}<br /><span>{money(t.exitPrice)}</span></td><td className={t.pnl >= 0 ? "positive" : "negative"}>{money(t.pnl)}<br /><span>{percent(t.pnlPercent)}</span></td><td>{{ signal: "规则离场", stop_loss: "止损", take_profit: "止盈", end: "期末强平" }[t.reason]}</td></tr>)}</tbody></table></div><div className="inline-actions"><button disabled={page === 0} onClick={() => setPage(page - 1)}>上一页</button><span>{page + 1} / {Math.ceil(run.result.trades.length / 8)}</span><button disabled={(page + 1) * 8 >= run.result.trades.length} onClick={() => setPage(page + 1)}>下一页</button></div></> : <p className="notice">没有产生交易。可检查条件是否过严、指标预热长度与数据覆盖；零交易不是生成失败。</p>}
        </>}
      </section>
    </div>
    <section className="panel comparison"><div className="panel-title"><h2>本地研究记录</h2><span className="subtle">最多 4 份 · 不含模型配置</span></div><div className="inline-actions"><button onClick={restore}>读取浏览器记录</button><label className="compact-file">导入完整 JSON 恢复<input type="file" accept=".json" onChange={e => { void importRun(e.target.files?.[0]); e.target.value = ""; }} /></label><button onClick={() => { try { localStorage.removeItem("quant-research-runs-v1"); setSaved([]); setMessage("浏览器研究记录已清除，已导出的文件仍可导入恢复。"); } catch { setError("无法访问浏览器存储。"); } }}>清除本地记录</button></div>{saved.length ? <div className="table-scroll"><table><thead><tr><th>研究 / 数据</th><th>本金 / 周期 / 成本</th><th>净收益</th><th>最大回撤</th><th>交易</th><th>查看</th></tr></thead><tbody>{saved.map(item => <tr key={item.id}><td>{item.name}<br /><span>{item.source}</span></td><td>{money(item.result.config.initialCapital)} / {item.result.config.interval}<br /><span>费 {percent(item.result.config.feeRate)} / 滑 {percent(item.result.config.slippageRate ?? 0)}</span></td><td>{percent(item.result.metrics.totalReturn)}</td><td>{percent(item.result.metrics.maxDrawdown)}</td><td>{item.result.trades.length}</td><td><button onClick={() => { setRun(item); setPage(0); setMessage("已打开保存的结果快照。左侧编辑器保持现有输入，导出使用当前结果快照。"); }}>打开结果</button></td></tr>)}</tbody></table></div> : <p className="hint">还没有载入记录。不同数据、周期和成本的结果不宜直接比较；完整 JSON 保留策略、原始数据及执行参数。</p>}</section>
  </div>;
}
