import { APP_NAME } from "@/types";

export function Footer() {
  return (
    <footer className="border-t border-border bg-background">
      <div className="mx-auto max-w-7xl px-4 py-8">
        <div className="flex flex-col items-center justify-between gap-4 sm:flex-row">
          <p className="text-sm text-muted-foreground">
            © {new Date().getFullYear()} {APP_NAME}. 仅供学习研究，不构成投资建议。
          </p>
          <p className="text-xs text-muted-foreground">
            数据来源：Binance · 量化回测仅供参考
          </p>
        </div>
      </div>
    </footer>
  );
}
