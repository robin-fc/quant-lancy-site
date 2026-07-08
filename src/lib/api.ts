/** 前端统一鉴权请求封装 */

const TOKEN_KEY = "quant-auth-token";

export function getToken(): string | null {
  if (typeof window === "undefined") return null;
  return localStorage.getItem(TOKEN_KEY);
}

export function setToken(token: string | null) {
  if (typeof window === "undefined") return;
  if (token) localStorage.setItem(TOKEN_KEY, token);
  else localStorage.removeItem(TOKEN_KEY);
}

/** 自动注入 Bearer token 的 fetch */
export async function authFetch(input: string, init: RequestInit = {}): Promise<Response> {
  const token = getToken();
  const headers = new Headers(init.headers);
  if (token) headers.set("Authorization", `Bearer ${token}`);
  if (init.body && !headers.has("Content-Type")) {
    headers.set("Content-Type", "application/json");
  }
  return fetch(input, { ...init, headers });
}

/** 解析 API 错误信息 */
export async function parseApiError(res: Response): Promise<string> {
  try {
    const data = await res.json();
    return data.error || data.message || `请求失败 (${res.status})`;
  } catch {
    return `请求失败 (${res.status})`;
  }
}

/** 统一 JSON 请求封装（带错误抛出） */
export async function apiRequest<T = any>(
  input: string,
  init: RequestInit = {}
): Promise<T> {
  const res = await authFetch(input, init);
  if (!res.ok) {
    throw new Error(await parseApiError(res));
  }
  return res.json();
}
