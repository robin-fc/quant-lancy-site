import { clsx, type ClassValue } from "clsx";
import { twMerge } from "tailwind-merge";

/** 合并 Tailwind 类名 */
export function cn(...inputs: ClassValue[]) {
  return twMerge(clsx(inputs));
}

/** 根据价格量级自适应小数位 */
export function formatPrice(price: number, decimals?: number): string {
  if (!isFinite(price)) return "--";
  if (decimals === undefined) {
    if (price >= 1000) decimals = 2;
    else if (price >= 1) decimals = 4;
    else if (price >= 0.01) decimals = 6;
    else decimals = 8;
  }
  return price.toLocaleString("en-US", {
    minimumFractionDigits: decimals,
    maximumFractionDigits: decimals,
  });
}

/** 百分比格式化（带正负号） */
export function formatPercent(value: number, decimals = 2): string {
  if (!isFinite(value)) return "--";
  const sign = value > 0 ? "+" : "";
  return `${sign}${(value * 100).toFixed(decimals)}%`;
}

/** 普通数字格式化 */
export function formatNumber(value: number, decimals = 2): string {
  if (!isFinite(value)) return "--";
  return value.toLocaleString("en-US", {
    minimumFractionDigits: decimals,
    maximumFractionDigits: decimals,
  });
}

/** 紧凑数字（如 1.2M、3.4B） */
export function formatCompact(value: number): string {
  if (!isFinite(value)) return "--";
  return new Intl.NumberFormat("en-US", {
    notation: "compact",
    maximumFractionDigits: 2,
  }).format(value);
}

/** 日期格式化 */
export function formatDate(time: number | string, withTime = false): string {
  const d = typeof time === "number" ? new Date(time) : new Date(time);
  const date = d.toLocaleDateString("zh-CN", {
    year: "numeric",
    month: "2-digit",
    day: "2-digit",
  });
  if (withTime) {
    const t = d.toLocaleTimeString("zh-CN", { hour: "2-digit", minute: "2-digit" });
    return `${date} ${t}`;
  }
  return date;
}

/** 相对时间（xx 前） */
export function timeAgo(time: number | string): string {
  const now = Date.now();
  const t = typeof time === "number" ? time : new Date(time).getTime();
  const diff = now - t;
  const seconds = Math.floor(diff / 1000);
  if (seconds < 60) return `${seconds}秒前`;
  const minutes = Math.floor(seconds / 60);
  if (minutes < 60) return `${minutes}分钟前`;
  const hours = Math.floor(minutes / 60);
  if (hours < 24) return `${hours}小时前`;
  const days = Math.floor(hours / 24);
  return `${days}天前`;
}

/** Promise 延时 */
export function delay(ms: number): Promise<void> {
  return new Promise((resolve) => setTimeout(resolve, ms));
}

/** 生成简单 ID */
export function genId(): string {
  return Math.random().toString(36).slice(2) + Date.now().toString(36);
}
