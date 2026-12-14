"use client";
import Link from "next/link";
import { useEffect, useRef, useState } from "react";
import type { Ticker } from "@/types";
export function Markets() {
  const [tickers, setTickers] = useState<Ticker[]>([]);
  const [error, setError] = useState("");
  const [busy, setBusy] = useState(false);
  const [query, setQuery] = useState("");
  const [time, setTime] = useState("");
  const [revision, setRevision] = useState(0);
  const controller = useRef<AbortController | null>(null);
  useEffect(() => {
    const abort = new AbortController(); controller.current = abort;
    async function load() {
      setBusy(true); setError("");
      try {
        const res = await fetch("/api/crypto/tickers", { signal: abort.signal });
        const data = await res.json();
        if (!res.ok || !Array.isArray(data.tickers)) throw new Error("unavailable");
        setTickers(data.tickers); setTime(new Date().toISOString());
      } catch { if (!abort.signal.aborted) setError("公开行情暂不可用，请稍后重试；也可在工作台导入本地 OHLCV 继续研究。"); }
      finally { if (!abort.signal.aborted) setBusy(false); }
    }
    void load(); return () => abort.abort();
  }, [revision]);
  const shown = tickers.filter(t => t.symbol.includes(query.toUpperCase()));
  return <div className="guide" style={{ maxWidth: 1100 }}><span className="eyebrow">PUBLIC MARKET DATA / BINANCE</span><h1>公开行情快照</h1><p>24 小时价格与成交量。行情快照不是策略信号，也不会自动产生订单。{time && `最近获取：${time}`}</p><div className="inline-actions"><button disabled={busy} onClick={() => setRevision(revision + 1)}>刷新 / 重试</button>{busy && <button onClick={() => { controller.current?.abort(); setBusy(false); setError("行情请求已取消，可点击刷新重试。"); }}>取消请求</button>}<Link href="/backtest">进入研究工作台 →</Link></div><label>筛选已加载交易对<input value={query} onChange={e => setQuery(e.target.value)} placeholder="如 BTC、ETH" /></label><div aria-live="polite">{busy && <p>正在获取公开行情…</p>}{error && <p role="alert" className="error">{error}</p>}</div>{shown.length ? <div className="table-scroll"><table><thead><tr><th>交易对</th><th>最新价</th><th>24h 涨跌</th><th>24h 报价币成交额</th><th>下一步</th></tr></thead><tbody>{shown.map(t => <tr key={t.symbol}><td>{t.symbol}</td><td>{t.lastPrice.toLocaleString("zh-CN", { maximumFractionDigits: 8 })}</td><td className={t.priceChangePercent >= 0 ? "positive" : "negative"}>{t.priceChangePercent.toFixed(2)}%</td><td>{t.quoteVolume.toLocaleString("zh-CN", { maximumFractionDigits: 0 })}</td><td><Link href="/backtest">回测规则</Link></td></tr>)}</tbody></table></div> : !busy && !error && <p className="notice">没有匹配的已加载交易对，请调整筛选或刷新行情。</p>}</div>;
}
