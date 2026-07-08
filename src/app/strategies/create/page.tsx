"use client";

import { useEffect, useState } from "react";
import { useRouter } from "next/navigation";
import { useAuthStore } from "@/store/auth";
import { apiRequest } from "@/lib/api";
import { Button } from "@/components/ui/button";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { Input, Textarea } from "@/components/ui/input";
import { Badge } from "@/components/ui/badge";
import { Loading, FullLoading } from "@/components/ui/loading";
import { StrategyConditionView } from "@/components/strategy-condition-view";
import type {
  Strategy,
  GenerateStrategyResponse,
  CryptoSymbol,
} from "@/types";

type StrategyDraft = Omit<
  Strategy,
  "id" | "user_id" | "created_at" | "updated_at"
>;

export default function CreateStrategyPage() {
  const { token } = useAuthStore();
  const router = useRouter();

  const [prompt, setPrompt] = useState("");
  const [symbolQuery, setSymbolQuery] = useState("");
  const [symbolResults, setSymbolResults] = useState<CryptoSymbol[]>([]);
  const [selectedSymbol, setSelectedSymbol] = useState("");

  const [generating, setGenerating] = useState(false);
  const [aiExplanation, setAiExplanation] = useState("");
  const [warnings, setWarnings] = useState<string[]>([]);
  const [fallback, setFallback] = useState(false);

  const [draft, setDraft] = useState<StrategyDraft | null>(null);
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState("");

  const [templates, setTemplates] = useState<Strategy[]>([]);
  const [loadingTemplates, setLoadingTemplates] = useState(false);

  useEffect(() => {
    if (!token) {
      router.replace("/login");
    }
  }, [token, router]);

  // 币种搜索（防抖）
  useEffect(() => {
    if (!symbolQuery.trim()) {
      setSymbolResults([]);
      return;
    }
    const timer = setTimeout(async () => {
      try {
        const data = await apiRequest<{ symbols: CryptoSymbol[] }>(
          `/api/crypto/search?q=${encodeURIComponent(symbolQuery)}`
        );
        setSymbolResults(data.symbols || []);
      } catch {
        /* 忽略搜索错误 */
      }
    }, 300);
    return () => clearTimeout(timer);
  }, [symbolQuery]);

  // 加载模板
  useEffect(() => {
    if (!token) return;
    setLoadingTemplates(true);
    apiRequest<{ templates: Strategy[] }>("/api/strategies/templates")
      .then((data) => setTemplates(data.templates || []))
      .catch(() => {})
      .finally(() => setLoadingTemplates(false));
  }, [token]);

  const handleGenerate = async () => {
    if (!prompt.trim()) {
      setError("请输入策略描述");
      return;
    }
    setGenerating(true);
    setError("");
    try {
      const data = await apiRequest<GenerateStrategyResponse>(
        "/api/strategies/generate",
        {
          method: "POST",
          body: JSON.stringify({
            prompt,
            symbol: selectedSymbol || undefined,
          }),
        }
      );
      setDraft(data.strategy);
      setAiExplanation(data.ai_explanation);
      setWarnings(data.warnings || []);
      setFallback(data.fallback);
    } catch (err: unknown) {
      setError(err instanceof Error ? err.message : "AI 生成失败");
    } finally {
      setGenerating(false);
    }
  };

  const handleLoadTemplate = (template: Strategy) => {
    setDraft({
      name: template.name,
      description: template.description,
      natural_language: template.natural_language,
      entry_conditions: template.entry_conditions,
      exit_conditions: template.exit_conditions,
      entry_logic: template.entry_logic,
      exit_logic: template.exit_logic,
      position_size: template.position_size,
      stop_loss: template.stop_loss,
      take_profit: template.take_profit,
      is_public: false,
      source: "manual",
    });
    setAiExplanation("");
    setWarnings([]);
    setFallback(false);
  };

  const handleSave = async () => {
    if (!draft) return;
    if (!draft.name.trim()) {
      setError("请填写策略名称");
      return;
    }
    setSaving(true);
    setError("");
    try {
      await apiRequest("/api/strategies", {
        method: "POST",
        body: JSON.stringify(draft),
      });
      router.push("/strategies");
    } catch (err: unknown) {
      setError(err instanceof Error ? err.message : "保存失败");
    } finally {
      setSaving(false);
    }
  };

  if (!token) {
    return <FullLoading text="请先登录..." />;
  }

  return (
    <div className="mx-auto max-w-7xl px-4 py-8">
      <h1 className="mb-6 text-2xl font-bold">创建策略</h1>

      {error && (
        <div className="mb-4 rounded-md border border-danger/30 bg-danger/10 px-4 py-3 text-sm text-danger">
          {error}
        </div>
      )}

      <div className="grid gap-6 lg:grid-cols-2">
        {/* 左侧：AI 生成区 */}
        <div className="space-y-6">
          <Card>
            <CardHeader>
              <CardTitle>AI 生成策略</CardTitle>
            </CardHeader>
            <CardContent className="space-y-4">
              <div>
                <label className="mb-2 block text-sm text-muted-foreground">
                  策略描述
                </label>
                <Textarea
                  placeholder="例如：RSI低于30买入，高于70卖出"
                  value={prompt}
                  onChange={(e) => setPrompt(e.target.value)}
                  rows={5}
                />
              </div>

              <div className="relative">
                <label className="mb-2 block text-sm text-muted-foreground">
                  交易标的（可选）
                </label>
                <Input
                  placeholder="搜索币种，如 BTC"
                  value={symbolQuery}
                  onChange={(e) => setSymbolQuery(e.target.value)}
                />
                {selectedSymbol && (
                  <div className="mt-1 text-xs text-primary">
                    已选择：{selectedSymbol}
                  </div>
                )}
                {symbolResults.length > 0 && (
                  <div className="absolute z-10 mt-1 max-h-48 w-full overflow-auto rounded-md border border-border bg-card shadow-lg">
                    {symbolResults.map((s) => (
                      <button
                        key={s.symbol}
                        onClick={() => {
                          setSelectedSymbol(s.symbol);
                          setSymbolQuery("");
                          setSymbolResults([]);
                        }}
                        className="flex w-full items-center justify-between px-3 py-2 text-left text-sm hover:bg-background"
                      >
                        <span>{s.symbol}</span>
                        <span className="text-xs text-muted-foreground">
                          {s.name}
                        </span>
                      </button>
                    ))}
                  </div>
                )}
              </div>

              <Button
                onClick={handleGenerate}
                disabled={generating}
                className="w-full"
              >
                {generating ? (
                  <Loading text="AI 生成中..." />
                ) : (
                  "AI 生成策略"
                )}
              </Button>

              {aiExplanation && (
                <div className="space-y-3 rounded-md border border-border bg-background p-4">
                  <div className="flex items-center gap-2">
                    <span className="text-sm font-medium">AI 说明</span>
                    {fallback && (
                      <Badge variant="muted">降级模式</Badge>
                    )}
                  </div>
                  <p className="text-sm text-muted-foreground">
                    {aiExplanation}
                  </p>
                  {warnings.length > 0 && (
                    <div className="space-y-1">
                      {warnings.map((w, i) => (
                        <p key={i} className="text-xs text-amber-400">
                          注意 {w}
                        </p>
                      ))}
                    </div>
                  )}
                </div>
              )}
            </CardContent>
          </Card>

          {/* 模板区 */}
          <Card>
            <CardHeader>
              <CardTitle>从模板开始</CardTitle>
            </CardHeader>
            <CardContent>
              {loadingTemplates ? (
                <Loading text="加载模板..." />
              ) : templates.length === 0 ? (
                <p className="text-sm text-muted-foreground">暂无模板</p>
              ) : (
                <div className="space-y-2">
                  {templates.map((t) => (
                    <button
                      key={t.id}
                      onClick={() => handleLoadTemplate(t)}
                      className="w-full rounded-md border border-border bg-background px-4 py-3 text-left transition-colors hover:border-primary/50"
                    >
                      <div className="font-medium">{t.name}</div>
                      <div className="text-xs text-muted-foreground">
                        {t.description}
                      </div>
                    </button>
                  ))}
                </div>
              )}
            </CardContent>
          </Card>
        </div>

        {/* 右侧：预览/编辑区 */}
        <div>
          <Card className="lg:sticky lg:top-20">
            <CardHeader>
              <CardTitle>策略预览</CardTitle>
            </CardHeader>
            <CardContent>
              {!draft ? (
                <div className="flex h-64 items-center justify-center text-center text-sm text-muted-foreground">
                  请通过 AI 生成或选择模板
                </div>
              ) : (
                <div className="space-y-4">
                  <div>
                    <label className="mb-2 block text-sm text-muted-foreground">
                      策略名称
                    </label>
                    <Input
                      value={draft.name}
                      onChange={(e) =>
                        setDraft({ ...draft, name: e.target.value })
                      }
                    />
                  </div>

                  <div>
                    <label className="mb-2 block text-sm text-muted-foreground">
                      策略描述
                    </label>
                    <Textarea
                      value={draft.description}
                      onChange={(e) =>
                        setDraft({ ...draft, description: e.target.value })
                      }
                      rows={3}
                    />
                  </div>

                  <div>
                    <label className="mb-2 block text-sm text-muted-foreground">
                      入场条件（{draft.entry_logic}）
                    </label>
                    <StrategyConditionView
                      conditions={draft.entry_conditions}
                      logic={draft.entry_logic}
                    />
                  </div>

                  <div>
                    <label className="mb-2 block text-sm text-muted-foreground">
                      出场条件（{draft.exit_logic}）
                    </label>
                    <StrategyConditionView
                      conditions={draft.exit_conditions}
                      logic={draft.exit_logic}
                    />
                  </div>

                  <div className="grid grid-cols-3 gap-3">
                    <div>
                      <label className="mb-2 block text-sm text-muted-foreground">
                        仓位比例
                      </label>
                      <Input
                        type="number"
                        step="0.05"
                        min="0"
                        max="1"
                        value={draft.position_size}
                        onChange={(e) =>
                          setDraft({
                            ...draft,
                            position_size: Number(e.target.value),
                          })
                        }
                      />
                    </div>
                    <div>
                      <label className="mb-2 block text-sm text-muted-foreground">
                        止损
                      </label>
                      <Input
                        type="number"
                        step="0.01"
                        min="0"
                        placeholder="如 0.05"
                        value={draft.stop_loss ?? ""}
                        onChange={(e) =>
                          setDraft({
                            ...draft,
                            stop_loss: e.target.value
                              ? Number(e.target.value)
                              : undefined,
                          })
                        }
                      />
                    </div>
                    <div>
                      <label className="mb-2 block text-sm text-muted-foreground">
                        止盈
                      </label>
                      <Input
                        type="number"
                        step="0.01"
                        min="0"
                        placeholder="如 0.1"
                        value={draft.take_profit ?? ""}
                        onChange={(e) =>
                          setDraft({
                            ...draft,
                            take_profit: e.target.value
                              ? Number(e.target.value)
                              : undefined,
                          })
                        }
                      />
                    </div>
                  </div>

                  <Button
                    onClick={handleSave}
                    disabled={saving}
                    className="w-full"
                  >
                    {saving ? <Loading text="保存中..." /> : "保存策略"}
                  </Button>
                </div>
              )}
            </CardContent>
          </Card>
        </div>
      </div>
    </div>
  );
}
