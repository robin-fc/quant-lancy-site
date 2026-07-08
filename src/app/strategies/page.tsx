"use client";

import { useEffect, useState } from "react";
import { useRouter } from "next/navigation";
import Link from "next/link";
import { useAuthStore } from "@/store/auth";
import { apiRequest } from "@/lib/api";
import { Button } from "@/components/ui/button";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { Badge } from "@/components/ui/badge";
import { FullLoading } from "@/components/ui/loading";
import type { Strategy } from "@/types";
import { formatDate } from "@/lib/utils";

const SOURCE_BADGE: Record<
  string,
  { label: string; variant: "primary" | "success" | "muted" }
> = {
  ai: { label: "AI", variant: "primary" },
  template: { label: "模板", variant: "muted" },
  manual: { label: "手动", variant: "success" },
};

export default function StrategiesPage() {
  const { token } = useAuthStore();
  const router = useRouter();
  const [tab, setTab] = useState<"mine" | "template">("mine");
  const [strategies, setStrategies] = useState<Strategy[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState("");

  useEffect(() => {
    if (!token) {
      router.replace("/login");
    }
  }, [token, router]);

  const loadStrategies = async () => {
    setLoading(true);
    setError("");
    try {
      if (tab === "mine") {
        const data = await apiRequest<{ strategies: Strategy[] }>(
          "/api/strategies"
        );
        setStrategies(data.strategies || []);
      } else {
        const data = await apiRequest<{ templates: Strategy[] }>(
          "/api/strategies/templates"
        );
        setStrategies(data.templates || []);
      }
    } catch (err: unknown) {
      setError(err instanceof Error ? err.message : "加载策略失败");
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    if (token) loadStrategies();
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [token, tab]);

  if (!token) {
    return <FullLoading text="请先登录..." />;
  }

  return (
    <div className="mx-auto max-w-7xl px-4 py-8">
      <div className="mb-6 flex items-center justify-between">
        <div>
          <h1 className="text-2xl font-bold">策略管理</h1>
          <p className="mt-1 text-sm text-muted-foreground">
            管理你的量化交易策略
          </p>
        </div>
        <Link href="/strategies/create">
          <Button>创建策略</Button>
        </Link>
      </div>

      {/* 标签切换 */}
      <div className="mb-6 flex gap-2 border-b border-border">
        <button
          onClick={() => setTab("mine")}
          className={`border-b-2 px-4 py-2 text-sm font-medium transition-colors ${
            tab === "mine"
              ? "border-primary text-primary"
              : "border-transparent text-muted-foreground hover:text-foreground"
          }`}
        >
          我的策略
        </button>
        <button
          onClick={() => setTab("template")}
          className={`border-b-2 px-4 py-2 text-sm font-medium transition-colors ${
            tab === "template"
              ? "border-primary text-primary"
              : "border-transparent text-muted-foreground hover:text-foreground"
          }`}
        >
          模板策略
        </button>
      </div>

      {error && (
        <div className="mb-4 rounded-md border border-danger/30 bg-danger/10 px-4 py-3 text-sm text-danger">
          {error}
        </div>
      )}

      {loading ? (
        <FullLoading text="加载策略中..." />
      ) : strategies.length === 0 ? (
        <div className="flex flex-col items-center justify-center py-20 text-center">
          <p className="text-muted-foreground">暂无策略</p>
          {tab === "mine" && (
            <Link href="/strategies/create" className="mt-4">
              <Button>创建第一个策略</Button>
            </Link>
          )}
        </div>
      ) : (
        <div className="grid gap-4 md:grid-cols-2 lg:grid-cols-3">
          {strategies.map((strategy) => {
            const sourceBadge =
              SOURCE_BADGE[strategy.source] || SOURCE_BADGE.manual;
            return (
              <Link
                key={strategy.id}
                href={`/strategies/${strategy.id}`}
              >
                <Card className="h-full transition-colors hover:border-primary/50">
                  <CardHeader>
                    <div className="flex items-start justify-between gap-2">
                      <CardTitle className="text-base">
                        {strategy.name}
                      </CardTitle>
                      <Badge variant={sourceBadge.variant}>
                        {sourceBadge.label}
                      </Badge>
                    </div>
                  </CardHeader>
                  <CardContent>
                    <p className="mb-4 line-clamp-2 text-sm text-muted-foreground">
                      {strategy.description || "暂无描述"}
                    </p>
                    <div className="flex flex-wrap gap-4 text-xs text-muted-foreground">
                      <span>
                        入场条件 {strategy.entry_conditions?.length || 0}
                      </span>
                      <span>
                        出场条件 {strategy.exit_conditions?.length || 0}
                      </span>
                      <span>更新于 {formatDate(strategy.updated_at)}</span>
                    </div>
                  </CardContent>
                </Card>
              </Link>
            );
          })}
        </div>
      )}
    </div>
  );
}
