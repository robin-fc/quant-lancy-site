/** One deployment origin for canonical, social metadata, structured data and sitemap. */
export function siteUrl(): string {
  const value = process.env.NEXT_PUBLIC_SITE_URL || "https://quant.lancy.site";
  const url = new URL(value);
  if (!["http:", "https:"].includes(url.protocol) || url.username || url.password || url.search || url.hash || url.pathname !== "/") throw new Error("NEXT_PUBLIC_SITE_URL 必须是无路径、无凭据的 HTTP(S) 站点源地址");
  return url.origin;
}
