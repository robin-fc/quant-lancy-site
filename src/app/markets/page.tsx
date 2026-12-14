import type { Metadata } from "next";
import { Markets } from "@/components/markets";
export const metadata: Metadata = { title: "公开市场行情", description: "Binance 公开现货行情快照，无需帐号。可进入本地工作台验证交易规则。", alternates: { canonical: "/markets" }, openGraph: { type: "website", locale: "zh_CN", siteName: "Quant Lancy", images: [{ url: "/social.png", width: 1200, height: 630, alt: "Quant Lancy 策略研究工作台" }], title: "Quant Lancy 公开行情", url: "/markets" } };
export default function Page() { return <Markets />; }
