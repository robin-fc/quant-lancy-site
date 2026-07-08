import { cn } from "@/lib/utils";
import { Loader2 } from "lucide-react";

export function Loading({ className, text }: { className?: string; text?: string }) {
  return (
    <div className={cn("flex items-center justify-center gap-2 text-muted-foreground", className)}>
      <Loader2 className="h-4 w-4 animate-spin" />
      {text && <span className="text-sm">{text}</span>}
    </div>
  );
}

export function FullLoading({ text = "加载中..." }: { text?: string }) {
  return (
    <div className="flex h-[60vh] items-center justify-center">
      <Loading text={text} />
    </div>
  );
}
