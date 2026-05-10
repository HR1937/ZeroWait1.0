"use client";
import { useState, useEffect } from "react";
import { Skeleton } from "@/components/ui/Skeleton";
import { cn, formatDate } from "@/lib/utils";
import api from "@/lib/api";

// ── TYPES ──────────────────────────────────────────────────────────────────────
interface StatCard { label: string; value: string | number; delta?: string; deltaPositive?: boolean; icon: string; }
interface HourSlot { hour: number; count: number; }

export default function OwnerAnalytics() {
  const [period, setPeriod] = useState<"today" | "week" | "month">("today");
  const [data, setData] = useState<{
    tokenStats: Array<{ status: string; _count: { id: number } }>;
    avgConsultMins: number;
    noShowCount: number;
    peakHours: HourSlot[];
    reviewStats: { _avg: { rating: number | null }; _count: { id: number } };
  } | null>(null);
  const [loading, setLoading] = useState(true);

  useEffect(() => { loadAnalytics(); }, [period]);

  async function loadAnalytics() {
    setLoading(true);
    try {
      const hospitalId = localStorage.getItem("hospitalId") ?? "h1";
      const { data: res } = await api.get(`/analytics/hospital/${hospitalId}?period=${period}`);
      setData(res.data);
      setLoading(false);
    } catch { setLoading(false); }
  }

  const totalTokens = data?.tokenStats.reduce((s, t) => s + t._count.id, 0) ?? 0;
  const completed = data?.tokenStats.find(t => t.status === "COMPLETED")?._count?.id ?? 0;
  const noShow = data?.noShowCount ?? 0;

  const stats: StatCard[] = [
    { label: "Total Tokens",     value: totalTokens,                                        icon: "🎫", delta: "+12%",  deltaPositive: true  },
    { label: "Completed",        value: completed,                                           icon: "✅", delta: `${Math.round(completed / Math.max(totalTokens, 1) * 100)}%` },
    { label: "Avg Consult",      value: `${Math.round(data?.avgConsultMins ?? 0)} min`,      icon: "⏱️", delta: "-2m",   deltaPositive: true  },
    { label: "No-Shows",         value: noShow,                                              icon: "👻", delta: `-${noShow}`,  deltaPositive: false },
    { label: "Avg Rating",       value: data?.reviewStats._avg.rating?.toFixed(1) ?? "—",   icon: "⭐", delta: data?.reviewStats._count.id ? `${data.reviewStats._count.id} reviews` : undefined },
  ];

  return (
    <div className="min-h-screen bg-slate-50">
      {/* Header */}
      <header className="bg-white border-b border-slate-100 px-5 py-4 flex items-center justify-between">
        <div className="flex items-center gap-3">
          <div className="w-8 h-8 bg-teal-600 rounded-lg flex items-center justify-center text-white font-bold text-sm">ZW</div>
          <div>
            <h1 className="font-bold text-slate-800">Analytics</h1>
            <p className="text-xs text-slate-400">Hospital performance overview</p>
          </div>
        </div>
        {/* Period toggle */}
        <div className="flex bg-slate-100 rounded-xl p-1 gap-1">
          {(["today", "week", "month"] as const).map(p => (
            <button key={p} onClick={() => setPeriod(p)}
              className={cn("px-3 py-1.5 rounded-lg text-xs font-semibold transition-all capitalize",
                period === p ? "bg-white text-teal-600 shadow-sm" : "text-slate-400 hover:text-slate-600")}>
              {p === "today" ? "Today" : p === "week" ? "This Week" : "This Month"}
            </button>
          ))}
        </div>
      </header>

      <div className="max-w-5xl mx-auto px-4 py-6 space-y-6">
        {/* Stats Cards */}
        <div className="grid grid-cols-2 md:grid-cols-3 xl:grid-cols-5 gap-3 stagger-children">
          {loading ? (
            Array.from({ length: 5 }).map((_, i) => <Skeleton key={i} className="h-28 rounded-2xl" />)
          ) : stats.map(s => (
            <div key={s.label} className="zw-card p-4">
              <div className="flex items-start justify-between mb-3">
                <span className="text-2xl">{s.icon}</span>
                {s.delta && (
                  <span className={cn("text-xs font-semibold px-1.5 py-0.5 rounded-full",
                    s.deltaPositive === undefined ? "bg-slate-100 text-slate-500"
                      : s.deltaPositive ? "bg-green-100 text-green-700" : "bg-red-100 text-red-600")}>
                    {s.delta}
                  </span>
                )}
              </div>
              <p className="text-2xl font-black text-slate-800">{s.value}</p>
              <p className="text-xs text-slate-400 mt-0.5">{s.label}</p>
            </div>
          ))}
        </div>

        {/* Peak Hours Heatmap */}
        <div className="zw-card p-5">
          <h2 className="font-semibold text-slate-800 mb-4">Peak hours heatmap</h2>
          {loading ? (
            <Skeleton className="h-24" />
          ) : (
            <PeakHoursChart slots={data?.peakHours ?? []} />
          )}
        </div>

        {/* Two-column layout */}
        <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
          {/* Token status breakdown */}
          <div className="zw-card p-5">
            <h2 className="font-semibold text-slate-800 mb-4">Token breakdown</h2>
            {loading ? (
              <div className="space-y-2">{[1,2,3].map(i => <Skeleton key={i} className="h-8 rounded-lg" />)}</div>
            ) : (
              <TokenBreakdown stats={data?.tokenStats ?? []} total={totalTokens} />
            )}
          </div>

          {/* Operational insights */}
          <div className="zw-card p-5">
            <h2 className="font-semibold text-slate-800 mb-4">Operational insights</h2>
            <div className="space-y-3">
              {[
                {
                  icon: "⚡",
                  label: "Avg consultation",
                  value: `${Math.round(data?.avgConsultMins ?? 0)} min`,
                  note: data?.avgConsultMins && data.avgConsultMins > 15 ? "Above average — consider break intervals" : "Within target range",
                  good: !data?.avgConsultMins || data.avgConsultMins <= 15,
                },
                {
                  icon: "👻",
                  label: "No-show rate",
                  value: `${Math.round(noShow / Math.max(totalTokens, 1) * 100)}%`,
                  note: noShow > 5 ? "High — consider sending reminders earlier" : "Acceptable rate",
                  good: noShow <= 5,
                },
                {
                  icon: "⭐",
                  label: "Patient satisfaction",
                  value: data?.reviewStats._avg.rating ? `${data.reviewStats._avg.rating.toFixed(1)}/5` : "No reviews",
                  note: (data?.reviewStats._avg.rating ?? 5) >= 4 ? "Excellent — keep it up!" : "Room for improvement",
                  good: (data?.reviewStats._avg.rating ?? 5) >= 4,
                },
              ].map(item => (
                <div key={item.label} className={cn("rounded-xl p-3.5 border", item.good ? "bg-green-50 border-green-100" : "bg-amber-50 border-amber-100")}>
                  <div className="flex items-center justify-between mb-0.5">
                    <span className="text-sm font-semibold text-slate-700 flex items-center gap-1.5">
                      {item.icon} {item.label}
                    </span>
                    <span className="font-bold text-slate-800">{item.value}</span>
                  </div>
                  <p className={cn("text-xs", item.good ? "text-green-600" : "text-amber-700")}>{item.note}</p>
                </div>
              ))}
            </div>
          </div>
        </div>
      </div>
    </div>
  );
}

// ── PEAK HOURS CHART ──────────────────────────────────────────────────────────
function PeakHoursChart({ slots }: { slots: HourSlot[] }) {
  if (!slots.length) {
    // Show empty grid
    const mockSlots = Array.from({ length: 12 }, (_, i) => ({ hour: i + 7, count: 0 }));
    return <PeakGrid slots={mockSlots} max={1} />;
  }
  const max = Math.max(...slots.map(s => Number(s.count)), 1);
  const filled = Array.from({ length: 13 }, (_, i) => {
    const h = i + 7;
    return slots.find(s => s.hour === h) ?? { hour: h, count: 0 };
  });
  return <PeakGrid slots={filled} max={max} />;
}

function PeakGrid({ slots, max }: { slots: HourSlot[]; max: number }) {
  return (
    <div>
      <div className="flex items-end gap-1.5">
        {slots.map(s => {
          const pct = Math.round((Number(s.count) / max) * 100);
          const h = s.hour;
          const label = h === 12 ? "12p" : h > 12 ? `${h - 12}p` : `${h}a`;
          return (
            <div key={h} className="flex-1 flex flex-col items-center gap-1">
              <div className="w-full flex flex-col justify-end" style={{ height: 60 }}>
                <div
                  className={cn("w-full rounded-t-sm transition-all",
                    pct === 0 ? "bg-slate-100" : pct > 70 ? "bg-red-400" : pct > 40 ? "bg-amber-400" : "bg-teal-400")}
                  style={{ height: `${Math.max(pct, 4)}%` }}
                  title={`${s.count} tokens`}
                />
              </div>
              <span className="text-[10px] text-slate-400">{label}</span>
            </div>
          );
        })}
      </div>
      <div className="flex items-center gap-3 mt-3 text-[10px] text-slate-400">
        <span className="flex items-center gap-1"><span className="w-2.5 h-2.5 rounded bg-teal-400 inline-block" /> Low</span>
        <span className="flex items-center gap-1"><span className="w-2.5 h-2.5 rounded bg-amber-400 inline-block" /> Medium</span>
        <span className="flex items-center gap-1"><span className="w-2.5 h-2.5 rounded bg-red-400 inline-block" /> Peak</span>
      </div>
    </div>
  );
}

// ── TOKEN BREAKDOWN ───────────────────────────────────────────────────────────
function TokenBreakdown({ stats, total }: { stats: Array<{ status: string; _count: { id: number } }>; total: number }) {
  const colors: Record<string, string> = {
    COMPLETED: "bg-teal-500", CONFIRMED: "bg-blue-400", CANCELLED: "bg-red-400",
    NO_SHOW: "bg-orange-400", EXPIRED: "bg-slate-300",
  };
  const labels: Record<string, string> = {
    COMPLETED: "Completed", CONFIRMED: "Confirmed", CANCELLED: "Cancelled",
    NO_SHOW: "No-show", EXPIRED: "Expired",
  };

  return (
    <div className="space-y-3">
      {stats.map(s => {
        const pct = Math.round((s._count.id / Math.max(total, 1)) * 100);
        return (
          <div key={s.status}>
            <div className="flex items-center justify-between mb-1">
              <span className="text-xs font-medium text-slate-600">{labels[s.status] ?? s.status}</span>
              <span className="text-xs font-bold text-slate-700">{s._count.id} <span className="text-slate-400">({pct}%)</span></span>
            </div>
            <div className="zw-progress-track">
              <div className={cn("zw-progress-fill", colors[s.status] ?? "bg-slate-300")} style={{ width: `${pct}%` }} />
            </div>
          </div>
        );
      })}
      {stats.length === 0 && <p className="text-sm text-slate-400 py-4 text-center">No data for this period</p>}
    </div>
  );
}
