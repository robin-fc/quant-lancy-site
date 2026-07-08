import { supabase } from "./supabase";
import { setToken } from "./api";
import type { Profile } from "@/types";

/** 注册 */
export async function register(email: string, password: string, username: string) {
  const { data, error } = await supabase.auth.signUp({
    email,
    password,
    options: { data: { username } },
  });
  if (error) throw new Error(error.message);
  return data;
}

/** 登录 */
export async function login(email: string, password: string) {
  const { data, error } = await supabase.auth.signInWithPassword({ email, password });
  if (error) throw new Error(error.message);
  if (data.session?.access_token) {
    setToken(data.session.access_token);
  }
  return data;
}

/** 登出 */
export async function logout() {
  await supabase.auth.signOut();
  setToken(null);
}

/** 获取用户资料 */
export async function getProfile(userId: string): Promise<Profile | null> {
  const { data } = await supabase
    .from("profiles")
    .select("*")
    .eq("id", userId)
    .single();
  return data as Profile | null;
}

/** 更新用户资料 */
export async function updateProfile(userId: string, updates: Partial<Profile>) {
  const { data, error } = await supabase
    .from("profiles")
    .update(updates as never)
    .eq("id", userId)
    .select()
    .single();
  if (error) throw new Error(error.message);
  return data as Profile;
}
