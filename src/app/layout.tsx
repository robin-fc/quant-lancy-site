import { siteUrl } from "@/lib/site-url";
import type { Metadata } from "next";
import "./globals.css";
import { Header } from "@/components/layout/header";
import { Footer } from "@/components/layout/footer";
export const metadata: Metadata = {
  metadataBase: new URL(siteUrl()),
  title: { default: "Quant Lancy · 加密资产策略研究与回测", template: "%s | Quant Lancy" },
  description: "无需帐号的加密资产策略研究工具：可编辑规则、导入 OHLCV、设置手续费与滑点、本地回测、保存比较和 JSON/CSV 导出。无实盘下单。",
  alternates: { canonical: "/" },
  openGraph: { type: "website", locale: "zh_CN", siteName: "Quant Lancy", title: "Quant Lancy · 加密资产策略研究与回测", description: "检查规则、验证数据、计入成本，保存可复现的本地研究记录。", url: "/", images: [{ url: "/social.png", width: 1200, height: 630, alt: "Quant Lancy 策略研究工作台" }] },
  twitter: { card: "summary_large_image", title: "Quant Lancy · 策略研究与回测", description: "编辑规则，导入数据，本地回测，导出研究。", images: ["/social.png"] },
};
export default function RootLayout({ children }: Readonly<{ children: React.ReactNode }>) {
  return <html lang="zh-CN"><body><a className="skip-link" href="#main">跳到主要内容</a><div className="flex min-h-screen flex-col"><Header /><main id="main" className="flex-1">{children}</main><Footer /></div></body></html>;
}
