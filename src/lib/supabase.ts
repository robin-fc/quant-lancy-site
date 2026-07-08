import { createClient, type SupabaseClient } from "@supabase/supabase-js";
import type { Database } from "@/types";

const supabaseUrl =
  process.env.NEXT_PUBLIC_SUPABASE_URL || "https://placeholder.supabase.co";
const supabaseAnonKey =
  process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY || "placeholder-anon-key";
const supabaseServiceKey = process.env.SUPABASE_SERVICE_ROLE_KEY || "";

/**
 * 浏览器端客户端（受 RLS 保护）
 * 用于前端直接读写用户自己的数据、以及验证 JWT token
 */
export const supabase = createClient<Database>(supabaseUrl, supabaseAnonKey, {
  auth: {
    persistSession: true,
    autoRefreshToken: true,
  },
});

/**
 * 服务端客户端（绕过 RLS，使用 service_role）
 * 仅在 API Route 中使用，用于读写公共数据或跨用户数据
 */
export function createServerClient(): SupabaseClient<Database> {
  if (!supabaseServiceKey) {
    throw new Error("SUPABASE_SERVICE_ROLE_KEY 未配置");
  }
  return createClient<Database>(supabaseUrl, supabaseServiceKey, {
    auth: {
      persistSession: false,
      autoRefreshToken: false,
    },
  });
}

/**
 * 从请求头中提取并验证当前用户
 * 使用 anon 客户端验证 JWT，返回 user 对象或 null
 */
export async function getCurrentUser(req?: Request) {
  const authHeader = req?.headers.get("authorization") || req?.headers.get("Authorization");
  const token = authHeader?.replace(/^Bearer\s+/i, "");
  if (!token) return null;

  const { data, error } = await supabase.auth.getUser(token);
  if (error || !data.user) return null;
  return data.user;
}
