import { Copy, Check } from "lucide-react";
import { useState } from "react";
import { cn } from "@/lib/utils";

export function shortenHash(s: string, n = 6): string {
  if (s.length <= n * 2 + 2) return s;
  return `${s.slice(0, n)}…${s.slice(-n)}`;
}

export function Hash({
  value,
  className,
  full,
}: {
  value: string;
  className?: string;
  full?: boolean;
}) {
  const [copied, setCopied] = useState(false);
  const display = full ? value : shortenHash(value);
  return (
    <button
      type="button"
      onClick={async (e) => {
        e.preventDefault();
        e.stopPropagation();
        try {
          await navigator.clipboard.writeText(value);
          setCopied(true);
          setTimeout(() => setCopied(false), 1500);
        } catch {
          // ignore
        }
      }}
      title={value}
      className={cn(
        "inline-flex items-center gap-1.5 font-mono text-foreground/90 hover:text-primary transition-colors group",
        className,
      )}
    >
      <span>{display}</span>
      {copied ? (
        <Check className="h-3 w-3 text-success" />
      ) : (
        <Copy className="h-3 w-3 opacity-0 group-hover:opacity-60" />
      )}
    </button>
  );
}

export function Tag({
  children,
  tone = "muted",
}: {
  children: React.ReactNode;
  tone?: "muted" | "primary" | "success" | "warning" | "destructive";
}) {
  const toneClass = {
    muted: "bg-muted/40 text-muted-foreground border-border",
    primary: "bg-primary/15 text-primary border-primary/30",
    success: "bg-success/15 text-success border-success/30",
    warning: "bg-warning/15 text-warning border-warning/30",
    destructive: "bg-destructive/15 text-destructive border-destructive/30",
  }[tone];
  return (
    <span
      className={cn(
        "inline-flex items-center px-1.5 py-0.5 rounded text-[10px] font-mono uppercase tracking-wider border",
        toneClass,
      )}
    >
      {children}
    </span>
  );
}
