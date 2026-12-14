import Link from "next/link";
export function Header() { return <header className="site-header"><Link className="brand" href="/">Q<span>Quant Lancy<small>策略研究</small></span></Link><nav aria-label="主导航"><Link href="/backtest">研究工作台</Link><Link href="/markets">公开行情</Link><Link href="/guide">方法与隐私</Link></nav></header>; }
