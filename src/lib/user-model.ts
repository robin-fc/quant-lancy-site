import { validateStrategy } from "./research";

export interface ModelSettings { provider: string; baseUrl: string; model: string; apiKey: string }
export function modelEndpoint(settings: ModelSettings): string {
  if (!settings.provider.trim() || !settings.model.trim() || !settings.apiKey.trim()) throw new Error("请填写服务商、模型和 API Key");
  let url: URL;
  try { url = new URL(settings.baseUrl); } catch { throw new Error("Base URL 格式无效"); }
  if (url.protocol !== "https:" || url.username || url.password || url.search || url.hash) throw new Error("仅支持无凭据、无查询参数的 HTTPS Base URL");
  const host = url.hostname.toLowerCase();
  if (host === "localhost" || host.endsWith(".local") || host.endsWith(".internal") || !host.includes(".") || /^[\d.]+$/.test(host) || host.includes(":")) throw new Error("请使用公开服务域名；当前不支持本地模型直连");
  return `${url.toString().replace(/\/$/, "")}/chat/completions`;
}
export async function requestStrategy(settings: ModelSettings, prompt: string, signal: AbortSignal) {
  const endpoint = modelEndpoint(settings);
  if (!prompt.trim() || prompt.length > 4000) throw new Error("策略描述需为 1–4000 个字符");
  // Browser direct only. No operator credentials or server-side arbitrary-URL proxy.
  const response = await fetch(endpoint, {
    method: "POST", redirect: "error", signal, headers: { "Content-Type": "application/json", Authorization: `Bearer ${settings.apiKey}` },
    body: JSON.stringify({ model: settings.model, temperature: 0.2, messages: [
      { role: "system", content: '将策略描述转换成纯 JSON，不含代码或 markdown。只允许现货做多。字段 name,entry_logic,exit_logic (AND/OR),position_size (0–1),entry_conditions,exit_conditions，可选stop_loss/take_profit (0–1)。条件格式 {"indicator":"RSI","params":{"period":14},"operator":"less_than","target":{"kind":"value","value":30}}。指标 PRICE,VOLUME,SMA,EMA,RSI,MACD,MACD_SIGNAL,MACD_HIST,BOLL_UPPER,BOLL_MIDDLE,BOLL_LOWER；指标参数period或fast/slow/signal或period/stdDev。operator:cross_above,cross_below,greater_than,less_than。target也可为 {"kind":"indicator","indicator":"SMA","params":{"period":20}}。不得加入任何凭据或额外字段。' },
      { role: "user", content: prompt },
    ] }),
  });
  if (!response.ok) throw new Error(`模型请求失败（HTTP ${response.status}），请检查权限、模型及服务商额度`);
  const data = await response.json();
  const content: unknown = data.choices?.[0]?.message?.content;
  if (typeof content !== "string" || content.includes(settings.apiKey)) throw new Error("模型返回格式不正确，请调整描述后重试");
  try { return validateStrategy(JSON.parse(content.replace(/^```(?:json)?\s*/, "").replace(/\s*```$/, ""))); }
  catch { throw new Error("模型结果不符合可执行策略格式，请调整描述后重试；未替换当前策略"); }
}
