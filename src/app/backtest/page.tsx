import type { Metadata } from "next";
import { ResearchWorkbench } from "@/components/research-workbench";
export const metadata: Metadata = { title: "研究工作台", robots: { index: false, follow: true }, alternates: { canonical: "/backtest" } };
export default function BacktestPage() { return <ResearchWorkbench />; }
