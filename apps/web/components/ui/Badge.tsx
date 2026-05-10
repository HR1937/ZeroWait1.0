"use client";
import { cn, tokenStatusMeta } from "@/lib/utils";

interface BadgeProps {
  status?: string;
  label?: string;
  variant?: "green" | "teal" | "blue" | "amber" | "red" | "slate" | "orange";
  dot?: boolean;
  className?: string;
}

export function Badge({ status, label, variant, dot = false, className }: BadgeProps) {
  const meta = status ? tokenStatusMeta(status) : null;
  const cls = meta?.color ?? (variant ? `zw-badge-${variant}` : "zw-badge-slate");
  const text = label ?? meta?.label ?? status ?? "";

  return (
    <span className={cn("zw-badge", cls, className)}>
      {dot && <span className="w-1.5 h-1.5 rounded-full bg-current" />}
      {text}
    </span>
  );
}

export function LiveDot({ connected }: { connected: boolean }) {
  return (
    <span className={cn("flex items-center gap-1.5 text-xs font-medium", connected ? "text-emerald-600" : "text-red-400")}>
      <span className={cn("w-1.5 h-1.5 rounded-full", connected ? "bg-emerald-500 animate-pulse" : "bg-red-400")} />
      {connected ? "Live" : "Reconnecting…"}
    </span>
  );
}
