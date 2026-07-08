"use client";

import Link from "next/link";
import { useEffect, useMemo, useState } from "react";
import { apiRequest } from "@/lib/api";
import { Card, CardContent } from "@/components/ui/card";
import { Input } from "@/components/ui/input";
import { Loading, FullLoading } from "@/components/ui/loading";
import { formatPrice, formatPercent, formatCompact } from "@/lib/utils";
import { DEFAULT_CRYPTOS, priceColor } from "@/types";
import type { Ticker, CryptoSymbol } from "@/types";
import { Search, TrendingDown, TrendingUp } from "lucide-react";

/** 兼容数组或 { data: [] } 形式的响应 */
function toArray<T>(data: unknown): T[] {
  if (Array.isArray(data)) return data as T[];
  if (data && typeof data === "object" && Array.isArray((data as any).data)) {
    return (data as any).data as T[];
  }
  return [];
}

export default function MarketsPage() {
  const [tickers, setTickers] = useState<Ticker[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState("");

  // 搜索
  const [query, setQuery] = useState("");
  const [results, setResults] = useState<CryptoSymbol[]>([]);
  const [searching, setSearching] = useState(false);
  const [showResults, setShowResults] = useState(false);

  // 币种名映射，便于展示
  const nameMap = useMemo(() => {
    const m = new Map<string, string>();
    DEFAULT_CRYPTOS.forEach((c) => m.set(c.symbol, c.name));
    return m;
  }, []);

  useEffect(() => {
    let active = true;
    (async () => {
      try {
        const data = await apiRequest<unknown>("/api/crypto/tickers");
        if (!active) return;
        setTickers(toArray<Ticker>(data));
      } catch (err: unknown) {
        if (!active) return;
        setError(err instanceof Error ? err.message : "加载行情失败");
      } finally {
        if (active) setLoading(false);
      }
    })();
    return () => {
      active = false;
    };
  }, []);

  // 防抖搜索
  useEffect(() => {
    const q = query.trim();
    if (!q) {
      setResults([]);
      setShowResults(false);
      return;
    }
    setSearching(true);
    const t = setTimeout(async () => {
      try {
        const data = await apiRequest<unknown>(
          `/api/crypto/search?q=${encodeURIComponent(q)}`
        );
        setResults(toArray<CryptoSymbol>(data));
        setShowResults(true);
      } catch {
        setResults([]);
        setShowResults(true);
      } finally {
        setSearching(false);
      }
    }, 300);
    return () => clearTimeout(t);
  }, [query]);

  const handleSelect = (symbol: string) => {
    setQuery("");
    setShowResults(false);
    setResults([]);
  };

  return (
    <div className="mx-auto max-w-7xl px-4 py-8">
      <div className="mb-6">
        <h1 className="text-2xl font-bold sm:text-3xl">市场行情</h1>
        <p className="mt-1 text-muted-foreground">主流加密货币实时行情数据</p>
      </div>

      {/* 搜索框 */}
      <div className="relative mb-6 max-w-md">
        <div className="relative">
          <Search className="pointer-events-none absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-muted-foreground" />
          <Input
            type="text"
            placeholder="搜索币种，如 BTC、Bitcoin"
            value={query}
            onChange={(e) => setQuery(e.target.value)}
            onFocus={() => results.length > 0 && setShowResults(true)}
            onBlur={() => setTimeout(() => setShowResults(false), 150)}
            className="pl-9"
          />
          {searching && (
            <Loading className="absolute right-3 top-1/2 -translate-y-1/2" />
          )}
        </div>

        {/* 搜索结果下拉 */}
        {showResults && query.trim() && (
          <div className="absolute z-20 mt-1 max-h-72 w-full overflow-y-auto rounded-md border border-border bg-card shadow-lg">
            {results.length === 0 ? (
              <div className="px-4 py-6 text-center text-sm text-muted-foreground">
                未找到匹配的币种
              </div>
            ) : (
              results.map((r) => (
                <Link
                  key={r.symbol}
                  href={`/markets/${r.symbol}`}
                  onMouseDown={(e) => e.preventDefault()}
                  onClick={() => handleSelect(r.symbol)}
                  className="flex items-center justify-between px-4 py-2.5 transition-colors hover:bg-background"
                >
                  <div className="flex items-center gap-2">
                    <span className="font-medium">{r.baseAsset}</span>
                    <span className="text-xs text-muted-foreground">/{r.quoteAsset}</span>
                  </div>
                  <span className="text-sm text-muted-foreground">{r.name}</span>
                </Link>
              ))
            )}
          </div>
        )}
      </div>

      {/* 行情表格 */}
      {loading ? (
        <FullLoading text="加载行情中..." />
      ) : error ? (
        <Card>
          <CardContent className="p-8 text-center text-sm text-danger">
            {error}
          </CardContent>
        </Card>
      ) : tickers.length === 0 ? (
        <Card>
          <CardContent className="p-8 text-center text-sm text-muted-foreground">
            暂无行情数据
          </CardContent>
        </Card>
      ) : (
        <Card className="overflow-hidden">
          <div className="overflow-x-auto">
            <table className="w-full text-sm">
              <thead>
                <tr className="border-b border-border text-left text-xs text-muted-foreground">
                  <th className="whitespace-nowrap px-4 py-3 font-medium">币种</th>
                  <th className="whitespace-nowrap px-4 py-3 text-right font-medium">最新价</th>
                  <th className="whitespace-nowrap px-4 py-3 text-right font-medium">24h 涨跌</th>
                  <th className="hidden whitespace-nowrap px-4 py-3 text-right font-medium sm:table-cell">
                    24h 最高
                  </th>
                  <th className="hidden whitespace-nowrap px-4 py-3 text-right font-medium sm:table-cell">
                    24h 最低
                  </th>
                  <th className="hidden whitespace-nowrap px-4 py-3 text-right font-medium md:table-cell">
                    24h 成交量
                  </th>
                </tr>
              </thead>
              <tbody>
                {tickers.map((t) => {
                  const change = t.priceChangePercent;
                  const isUp = change > 0;
                  return (
                    <tr
                      key={t.symbol}
                      onClick={() => {
                        if (typeof window !== "undefined") {
                          window.location.href = `/markets/${t.symbol}`;
                        }
                      }}
                      className="cursor-pointer border-b border-border transition-colors last:border-0 hover:bg-background"
                    >
                      <td className="whitespace-nowrap px-4 py-3">
                        <div className="flex items-center gap-2">
                          <span className="font-medium">{t.symbol.replace("USDT", "")}</span>
                          <span className="text-xs text-muted-foreground">
                            /USDT
                          </span>
                          {nameMap.get(t.symbol) && (
                            <span className="hidden text-xs text-muted-foreground lg:inline">
                              {nameMap.get(t.symbol)}
                            </span>
                          )}
                        </div>
                      </td>
                      <td className="whitespace-nowrap px-4 py-3 text-right tabular-nums">
                        {formatPrice(t.lastPrice)}
                      </td>
                      <td className="whitespace-nowrap px-4 py-3 text-right tabular-nums">
                        <span
                          className={`inline-flex items-center justify-end gap-0.5 ${priceColor(change)}`}
                        >
                          {isUp ? (
                            <TrendingUp className="h-3 w-3" />
                          ) : change < 0 ? (
                            <TrendingDown className="h-3 w-3" />
                          ) : null}
                          {formatPercent(change)}
                        </span>
                      </td>
                      <td className="hidden whitespace-nowrap px-4 py-3 text-right tabular-nums text-muted-foreground sm:table-cell">
                        {formatPrice(t.high)}
                      </td>
                      <td className="hidden whitespace-nowrap px-4 py-3 text-right tabular-nums text-muted-foreground sm:table-cell">
                        {formatPrice(t.low)}
                      </td>
                      <td className="hidden whitespace-nowrap px-4 py-3 text-right tabular-nums text-muted-foreground md:table-cell">
                        {formatCompact(t.quoteVolume || t.volume)}
                      </td>
                    </tr>
                  );
                })}
              </tbody>
            </table>
          </div>
        </Card>
      )}
    </div>
  );
}
