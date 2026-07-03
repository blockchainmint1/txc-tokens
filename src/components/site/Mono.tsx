import { Copy, Check, ExternalLink } from "lucide-react";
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
  href,
}: {
  value: string;
  className?: string;
  full?: boolean;
  href?: string;
}) {
  const [copied, setCopied] = useState(false);
  const display = full ? value : shortenHash(value);
  return (
    <span className={cn("inline-flex items-center gap-1.5", className)}>
      {href ? (
        <a
          href={href}
          target="_blank"
          rel="noreferrer"
          title={`${value} — open on mempool`}
          className="inline-flex items-center gap-1 font-mono text-foreground/90 hover:text-primary transition-colors"
        >
          <span>{display}</span>
          <ExternalLink className="h-3 w-3 opacity-60" />
        </a>
      ) : (
        <span title={value} className="font-mono text-foreground/90">
          {display}
        </span>
      )}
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
        title="copy"
        className="opacity-60 hover:opacity-100 transition-opacity"
      >
        {copied ? (
          <Check className="h-3 w-3 text-success" />
        ) : (
          <Copy className="h-3 w-3" />
        )}
      </button>
    </span>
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
