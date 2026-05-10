import { type ClassValue, clsx } from "clsx";
import { twMerge } from "tailwind-merge";

export function cn(...inputs: ClassValue[]) {
  return twMerge(clsx(inputs));
}

export function formatTime(date: Date | string | null): string {
  if (!date) return "—";
  return new Date(date).toLocaleTimeString("en-IN", { hour: "2-digit", minute: "2-digit", hour12: true });
}

export function formatDate(date: Date | string | null): string {
  if (!date) return "—";
  return new Date(date).toLocaleDateString("en-IN", { day: "numeric", month: "short", year: "numeric" });
}

export function relativeTime(date: Date | string): string {
  const d = new Date(date);
  const diff = Date.now() - d.getTime();
  if (diff < 60000) return "just now";
  if (diff < 3600000) return `${Math.floor(diff / 60000)}m ago`;
  if (diff < 86400000) return `${Math.floor(diff / 3600000)}h ago`;
  return formatDate(d);
}

export function waitLabel(mins: number): string {
  if (mins <= 0) return "Any moment now";
  if (mins < 60) return `~${mins} min`;
  const h = Math.floor(mins / 60);
  const m = mins % 60;
  return m > 0 ? `~${h}h ${m}m` : `~${h}h`;
}

export function tokenStatusMeta(status: string): { label: string; color: string } {
  const map: Record<string, { label: string; color: string }> = {
    REQUESTED:         { label: "Submitted",         color: "zw-badge-slate" },
    AWAITING_APPROVAL: { label: "Under Review",      color: "zw-badge-amber" },
    AWAITING_PAYMENT:  { label: "Payment Due",       color: "zw-badge-orange" },
    CONFIRMED:         { label: "Confirmed",          color: "zw-badge-teal" },
    ACTIVE:            { label: "Being seen now",    color: "zw-badge-green" },
    COMPLETED:         { label: "Completed",          color: "zw-badge-slate" },
    EXPIRED:           { label: "Expired",            color: "zw-badge-red" },
    CANCELLED:         { label: "Cancelled",          color: "zw-badge-red" },
    NO_SHOW:           { label: "No-show",            color: "zw-badge-red" },
    SWAPPED:           { label: "Swapped",            color: "zw-badge-blue" },
  };
  return map[status] ?? { label: status, color: "zw-badge-slate" };
}

export function queueStatusMeta(status: string): { label: string; color: string; icon: string } {
  const map: Record<string, { label: string; color: string; icon: string }> = {
    ACTIVE:    { label: "Active",     color: "zw-badge-green",  icon: "🟢" },
    PAUSED:    { label: "Paused",     color: "zw-badge-amber",  icon: "⏸️" },
    DELAYED:   { label: "Delayed",    color: "zw-badge-orange", icon: "⚠️" },
    EMERGENCY: { label: "Emergency",  color: "zw-badge-red",    icon: "🚨" },
    CLOSED:    { label: "Closed",     color: "zw-badge-slate",  icon: "🔒" },
    COMPLETED: { label: "Completed",  color: "zw-badge-slate",  icon: "✓" },
  };
  return map[status] ?? { label: status, color: "zw-badge-slate", icon: "❓" };
}
