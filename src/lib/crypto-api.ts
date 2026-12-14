/**
 * Binance 加密货币数据获取层
 * 多域名自动降级 + 超时重试 + 长历史分页
 */
import type { Kline, KlineInterval, Ticker, CryptoSymbol } from "@/types";
import { DEFAULT_CRYPTOS } from "@/types";
import { delay } from "./utils";

const BINANCE_HOSTS = [
  "https://api.binance.com",
  "https://api1.binance.com",
  "https://api2.binance.com",
  "https://api3.binance.com",
  "https://data-api.binance.vision",
];

let activeHostIndex = 0;

/** K 线周期 -> 毫秒 */
const INTERVAL_MS: Record<KlineInterval, number> = {
  "15m": 15 * 60 * 1000,
  "1h": 60 * 60 * 1000,
  "4h": 4 * 60 * 60 * 1000,
  "1d": 24 * 60 * 60 * 1000,
  "1w": 7 * 24 * 60 * 60 * 1000,
};

/** 带超时的 fetch */
async function fetchWithTimeout(url: string, timeoutMs = 8000, signal?: AbortSignal): Promise<Response> {
  const controller = new AbortController();
  const timer = setTimeout(() => controller.abort(), timeoutMs);
  try {
    return await fetch(url, {
      signal: signal ? AbortSignal.any([signal, controller.signal]) : controller.signal,
      headers: { "User-Agent": "quant-lancy-site/1.0" },
    });
  } finally {
    clearTimeout(timer);
  }
}

/** 依次尝试多个 Binance 域名 */
async function fetchBinance<T = any>(
  path: string,
  params: Record<string, string> = {},
  timeoutMs = 8000,
  signal?: AbortSignal
): Promise<T> {
  const query = new URLSearchParams(params).toString();
  let lastError: unknown;

  for (let attempt = 0; attempt < BINANCE_HOSTS.length; attempt++) {
    const idx = (activeHostIndex + attempt) % BINANCE_HOSTS.length;
    const host = BINANCE_HOSTS[idx];
    const url = `${host}${path}${query ? `?${query}` : ""}`;
    try {
      const res = await fetchWithTimeout(url, timeoutMs, signal);
      if (res.ok) {
        activeHostIndex = idx;
        return (await res.json()) as T;
      }
      // 限流时停止，不通过切换域名规避限制
      if (res.status === 429 || res.status === 418) {
        throw new Error("Binance 请求受限，请稍后重试或导入本地数据");
      }
      const text = await res.text();
      throw new Error(`Binance API ${res.status}: ${text.slice(0, 200)}`);
    } catch (e) {
      if (signal?.aborted || (e instanceof Error && e.message.includes("请求受限"))) throw e;
      lastError = e;
      continue;
    }
  }
  throw lastError instanceof Error ? lastError : new Error("所有 Binance 域名均不可用");
}

/** 解析 24h ticker */
function parseTicker(d: any): Ticker {
  return {
    symbol: d.symbol,
    lastPrice: parseFloat(d.lastPrice),
    priceChange: parseFloat(d.priceChange),
    priceChangePercent: parseFloat(d.priceChangePercent),
    high: parseFloat(d.highPrice),
    low: parseFloat(d.lowPrice),
    volume: parseFloat(d.volume),
    quoteVolume: parseFloat(d.quoteVolume),
  };
}

/** 获取 K 线（单次，最多 1000 根） */
export async function getKlines(
  symbol: string,
  interval: KlineInterval,
  limit = 200,
  startTime?: number,
  endTime?: number,
  signal?: AbortSignal
): Promise<Kline[]> {
  const params: Record<string, string> = {
    symbol: symbol.toUpperCase(),
    interval,
    limit: String(Math.min(limit, 1000)),
  };
  if (startTime) params.startTime = String(startTime);
  if (endTime) params.endTime = String(endTime);

  const raw = await fetchBinance<any[]>("/api/v3/klines", params, 5000, signal);
  return raw.map((k) => ({
    openTime: k[0],
    open: parseFloat(k[1]),
    high: parseFloat(k[2]),
    low: parseFloat(k[3]),
    close: parseFloat(k[4]),
    volume: parseFloat(k[5]),
    closeTime: k[6],
  }));
}

/** 分页获取长历史 K 线 */
export async function getKlinesRange(
  symbol: string,
  interval: KlineInterval,
  startTime: number,
  endTime: number,
  signal?: AbortSignal
): Promise<Kline[]> {
  const allKlines: Kline[] = [];
  let currentStart = startTime;

  while (currentStart < endTime) {
    const klines = await getKlines(symbol, interval, 1000, currentStart, endTime, signal);
    if (klines.length === 0) break;
    if (signal?.aborted) throw new Error("请求已取消");
    if (allKlines.length + klines.length > 20000 || klines[klines.length - 1].closeTime < currentStart) throw new Error("数据范围过大或接口分页无进展");
    allKlines.push(...klines);
    currentStart = klines[klines.length - 1].closeTime + 1;
    if (klines.length < 1000) break;
    await delay(200);
  }

  return allKlines;
}

/** 单个交易对 24h 行情 */
export async function getTicker(symbol: string): Promise<Ticker> {
  const data = await fetchBinance<any>("/api/v3/ticker/24hr", { symbol: symbol.toUpperCase() });
  return parseTicker(data);
}

/** 批量 24h 行情 */
export async function getBatchTickers(symbols: string[], signal?: AbortSignal): Promise<Ticker[]> {
  if (symbols.length === 0) return [];
  const params = { symbols: JSON.stringify(symbols.map((s) => s.toUpperCase())) };
  const data = await fetchBinance<any[]>("/api/v3/ticker/24hr", params, 5000, signal);
  return data.map(parseTicker);
}

/** 主流币行情（用于行情页） */
export async function getTopTickers(signal?: AbortSignal): Promise<Ticker[]> {
  const symbols = DEFAULT_CRYPTOS.map((c) => c.symbol);
  return getBatchTickers(symbols, signal);
}

/** 最新价格 */
export async function getPrice(symbol: string): Promise<number> {
  const data = await fetchBinance<any>("/api/v3/ticker/price", { symbol: symbol.toUpperCase() });
  return parseFloat(data.price);
}

/** 批量最新价格 */
export async function getBatchPrices(symbols: string[]): Promise<Record<string, number>> {
  if (symbols.length === 0) return {};
  const params = { symbols: JSON.stringify(symbols.map((s) => s.toUpperCase())) };
  const data = await fetchBinance<any[]>("/api/v3/ticker/price", params);
  const map: Record<string, number> = {};
  for (const d of data) map[d.symbol] = parseFloat(d.price);
  return map;
}

let exchangeSymbolsCache: CryptoSymbol[] | null = null;

/** 获取所有 USDT 交易对 */
export async function getExchangeSymbols(): Promise<CryptoSymbol[]> {
  if (exchangeSymbolsCache) return exchangeSymbolsCache;
  const data = await fetchBinance<any>("/api/v3/exchangeInfo", {}, 15000);
  const symbols: CryptoSymbol[] = data.symbols
    .filter((s: any) => s.quoteAsset === "USDT" && s.status === "TRADING")
    .map((s: any) => ({
      symbol: s.symbol,
      baseAsset: s.baseAsset,
      quoteAsset: s.quoteAsset,
      name: s.baseAsset,
    }));
  exchangeSymbolsCache = symbols;
  return symbols;
}

/** 搜索交易对 */
export async function searchSymbols(keyword: string): Promise<CryptoSymbol[]> {
  const upper = keyword.toUpperCase().trim();
  if (!upper) return DEFAULT_CRYPTOS.slice(0, 10);

  // 优先从默认池匹配
  const defaultMatches = DEFAULT_CRYPTOS.filter(
    (s) => s.symbol.includes(upper) || s.baseAsset.includes(upper)
  );
  if (defaultMatches.length >= 10) return defaultMatches.slice(0, 10);

  // 不够再从完整列表补充
  try {
    const all = await getExchangeSymbols();
    const allMatches = all.filter(
      (s) => s.symbol.includes(upper) || s.baseAsset.includes(upper)
    );
    // 合并去重
    const seen = new Set(defaultMatches.map((s) => s.symbol));
    for (const s of allMatches) {
      if (!seen.has(s.symbol)) {
        defaultMatches.push(s);
        seen.add(s.symbol);
      }
      if (defaultMatches.length >= 20) break;
    }
  } catch {
    // 忽略，返回默认匹配
  }
  return defaultMatches.slice(0, 20);
}

export { INTERVAL_MS };
