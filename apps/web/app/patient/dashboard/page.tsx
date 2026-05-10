"use client";
import { useEffect, useState, useRef } from "react";
import { PatientNav } from "@/components/layout/PatientNav";
import { SkeletonTokenCard, SkeletonList } from "@/components/ui/Skeleton";
import { Badge, LiveDot } from "@/components/ui/Badge";
import { formatTime, waitLabel, tokenStatusMeta } from "@/lib/utils";
import { getSocket } from "@/lib/socket";
import api from "@/lib/api";
import Link from "next/link";
import { cn } from "@/lib/utils";

interface TokenData {
  id: string; tokenNo: number; status: string; queueId: string;
  publicAccessCode: string;
  queue: { status: string; doctor: { user: { name: string } }; department: { name: string } };
}
interface EWT { estimatedMinutesFromNow: number; tokensAhead: number; estimatedTimestamp: string | null; avgConsultMins: number; }
interface Visit { id: string; createdAt: string; completedAt: string | null; prescriptions: Array<{ id: string }>; }

export default function PatientDashboard() {
  const [tokenData, setTokenData] = useState<{ token: TokenData; ewt: EWT } | null>(null);
  const [recentVisits, setRecentVisits] = useState<Visit[]>([]);
  const [loading, setLoading] = useState(true);
  const [connected, setConnected] = useState(false);
  const prevEWT = useRef<number | null>(null);
  const [ewtChanged, setEwtChanged] = useState(false);

  useEffect(() => { loadDashboard(); }, []);

  async function loadDashboard() {
    try {
      // In production: GET /patient/my-token and /patient/visits
      await new Promise(r => setTimeout(r, 600));
      setLoading(false);
    } catch { setLoading(false); }
  }

  useEffect(() => {
    if (!tokenData) return;
    const socket = getSocket();
    socket.on("connect", () => setConnected(true));
    socket.on("disconnect", () => setConnected(false));
    socket.emit("join:queue", tokenData.token.queueId);

    socket.on("queue:update", (data: { ewtMap?: Record<number, EWT>; queueStatus?: string }) => {
      const myEWT = data.ewtMap?.[tokenData.token.tokenNo];
      if (myEWT) {
        if (prevEWT.current !== null && Math.abs(myEWT.estimatedMinutesFromNow - prevEWT.current) >= 5) {
          setEwtChanged(true);
          setTimeout(() => setEwtChanged(false), 3000);
        }
        prevEWT.current = myEWT.estimatedMinutesFromNow;
        setTokenData(prev => prev ? { ...prev, ewt: myEWT } : null);
      }
    });

    return () => { socket.off("queue:update"); };
  }, [tokenData?.token.queueId]);

  const user = { name: "Aayush" }; // From auth context in production

  return (
    <div className="min-h-screen bg-slate-50">
      <PatientNav />

      <main className="pb-24 md:pb-8 md:ml-56">
        <div className="zw-container-md py-5">
          {/* Greeting */}
          <div className="mb-5">
            <h1 className="text-xl font-bold text-slate-800">
              Good {getGreeting()}, {user.name} 👋
            </h1>
            <p className="text-sm text-slate-400 mt-0.5">
              {new Date().toLocaleDateString("en-IN", { weekday: "long", day: "numeric", month: "long" })}
            </p>
          </div>

          {/* Active Token Card — emotional center */}
          <div className="mb-5">
            {loading ? (
              <SkeletonTokenCard />
            ) : tokenData ? (
              <ActiveTokenCard
                token={tokenData.token}
                ewt={tokenData.ewt}
                connected={connected}
                ewtChanged={ewtChanged}
              />
            ) : (
              <EmptyTokenState />
            )}
          </div>

          {/* Quick Actions */}
          <div className="grid grid-cols-4 gap-3 mb-6 stagger-children">
            {[
              { icon: "➕", label: "Book",       href: "/patient/book",   bg: "bg-teal-50",   text: "text-teal-600" },
              { icon: "📋", label: "Visits",     href: "/patient/visits", bg: "bg-blue-50",   text: "text-blue-600" },
              { icon: "💊", label: "Rx",         href: "/patient/visits", bg: "bg-purple-50", text: "text-purple-600" },
              { icon: "⛺", label: "Camps",      href: "/patient/camps",  bg: "bg-amber-50",  text: "text-amber-600" },
            ].map(a => (
              <Link key={a.label} href={a.href}
                className="flex flex-col items-center gap-1.5 bg-white border border-slate-100 rounded-2xl py-3.5 px-2 hover:border-teal-200 hover:shadow-sm transition-all">
                <span className={cn("w-10 h-10 rounded-xl flex items-center justify-center text-xl", a.bg)}>{a.icon}</span>
                <span className={cn("text-xs font-semibold", a.text)}>{a.label}</span>
              </Link>
            ))}
          </div>

          {/* Recent Visits */}
          <div className="zw-card">
            <div className="flex items-center justify-between px-5 py-4 border-b border-slate-50">
              <h2 className="font-semibold text-slate-700">Recent visits</h2>
              <Link href="/patient/visits" className="text-xs text-teal-600 hover:underline">View all</Link>
            </div>
            {loading ? (
              <div className="p-4"><SkeletonList count={3} /></div>
            ) : recentVisits.length > 0 ? (
              <div className="divide-y divide-slate-50">
                {recentVisits.map(v => (
                  <VisitRow key={v.id} visit={v} />
                ))}
              </div>
            ) : (
              <EmptyVisits />
            )}
          </div>
        </div>
      </main>
    </div>
  );
}

// ── ACTIVE TOKEN CARD ─────────────────────────────────────────────────────────
function ActiveTokenCard({
  token, ewt, connected, ewtChanged
}: { token: TokenData; ewt: EWT; connected: boolean; ewtChanged: boolean; }) {
  const est = ewt.estimatedTimestamp ? new Date(ewt.estimatedTimestamp) : null;
  const estimatedTime = formatTime(est);
  const isActive   = token.status === "ACTIVE";
  const isPayment  = token.status === "AWAITING_PAYMENT";

  // Status banner config
  const queueBanners: Record<string, { bg: string; icon: string; msg: string }> = {
    PAUSED:    { bg: "bg-amber-50 border-amber-200",  icon: "⏸️", msg: "Queue is temporarily paused. Estimated times may shift." },
    EMERGENCY: { bg: "bg-orange-50 border-orange-200", icon: "🚨", msg: "Emergency in progress. Your slot is held — times will update." },
    DELAYED:   { bg: "bg-orange-50 border-orange-200", icon: "⚠️", msg: "Slight delay. Your updated time is shown below." },
  };
  const banner = queueBanners[token.queue.status];

  return (
    <div className={cn(
      "zw-card overflow-hidden transition-all",
      isActive && "border-green-300 token-pulse",
      isPayment && "border-orange-300"
    )}>
      {/* Top accent bar */}
      <div className={cn("h-1.5 w-full", isActive ? "bg-green-500" : "bg-teal-500")} />

      {/* Queue status banner */}
      {banner && (
        <div className={cn("flex items-center gap-2 px-5 py-2.5 border-b text-sm", banner.bg)}>
          <span>{banner.icon}</span>
          <span className="text-slate-600 text-xs">{banner.msg}</span>
        </div>
      )}

      {/* EWT changed notification */}
      {ewtChanged && (
        <div className="bg-blue-50 border-b border-blue-100 px-5 py-2 flex items-center gap-2 animate-slideRight">
          <span className="text-sm">🔄</span>
          <span className="text-xs text-blue-700 font-medium">Wait time updated</span>
        </div>
      )}

      <div className="p-5 sm:p-6">
        {/* Doctor & status row */}
        <div className="flex items-start justify-between mb-4">
          <div>
            <p className="text-xs text-slate-400">{token.queue.department.name}</p>
            <p className="font-semibold text-slate-800">{token.queue.doctor.user.name}</p>
          </div>
          <div className="flex flex-col items-end gap-1.5">
            <Badge status={token.status} dot />
            <LiveDot connected={connected} />
          </div>
        </div>

        {/* Token number + EWT */}
        <div className="flex items-center gap-4 sm:gap-6">
          <div className={cn(
            "w-20 h-20 sm:w-24 sm:h-24 rounded-2xl flex flex-col items-center justify-center flex-shrink-0",
            isActive ? "bg-green-100 text-green-700" : "bg-teal-50 text-teal-700"
          )}>
            <span className="text-xs font-bold uppercase tracking-wide mb-0.5">Token</span>
            <span className="text-3xl sm:text-4xl font-black">#{token.tokenNo}</span>
          </div>

          <div className="flex-1 space-y-3">
            {isActive ? (
              <div className="bg-green-50 border border-green-200 rounded-xl p-3 text-center">
                <p className="text-green-700 font-bold text-lg">You're being seen now</p>
                <p className="text-green-500 text-xs mt-0.5">Please proceed to the doctor's room</p>
              </div>
            ) : isPayment ? (
              <div className="bg-orange-50 border border-orange-200 rounded-xl p-3">
                <p className="text-orange-700 font-semibold text-sm">Payment required to confirm slot</p>
                <Link href="/patient/pay" className="zw-btn zw-btn-primary zw-btn-sm mt-2 block text-center">
                  Pay Now →
                </Link>
              </div>
            ) : (
              <>
                <div className="flex items-center justify-between">
                  <span className="text-xs text-slate-400">People ahead</span>
                  <span className="font-bold text-slate-700">{ewt.tokensAhead}</span>
                </div>
                <div className="flex items-center justify-between">
                  <span className="text-xs text-slate-400">Est. consultation</span>
                  <span className="font-bold text-slate-700">{estimatedTime}</span>
                </div>
                <div className="flex items-center justify-between">
                  <span className="text-xs text-slate-400">Wait time</span>
                  <span className={cn("font-bold", ewt.estimatedMinutesFromNow <= 15 ? "text-orange-600" : "text-teal-600")}>
                    {waitLabel(ewt.estimatedMinutesFromNow)}
                  </span>
                </div>
              </>
            )}
          </div>
        </div>

        {/* Leave now alert */}
        {ewt.estimatedMinutesFromNow <= 15 && !isActive && (
          <div className="mt-4 bg-orange-50 border border-orange-200 rounded-xl px-4 py-3 flex items-center gap-3">
            <span className="text-xl">🚗</span>
            <div>
              <p className="text-orange-700 font-semibold text-sm">Time to head over!</p>
              <p className="text-orange-500 text-xs">Your turn is coming up. Leave for the hospital now.</p>
            </div>
          </div>
        )}

        {/* Access code + actions */}
        <div className="flex items-center gap-3 mt-4 pt-4 border-t border-slate-50">
          <div className="flex-1">
            <p className="text-xs text-slate-400 mb-0.5">Access code</p>
            <p className="font-mono font-bold text-slate-700 text-lg tracking-widest">{token.publicAccessCode}</p>
          </div>
          <Link href={`/patient/queue/${token.id}`}
            className="zw-btn zw-btn-primary zw-btn-sm">
            Live Queue →
          </Link>
          <button className="zw-btn zw-btn-ghost zw-btn-sm text-red-500 border-red-100 hover:border-red-200">
            Cancel
          </button>
        </div>
      </div>
    </div>
  );
}

// ── EMPTY STATES ──────────────────────────────────────────────────────────────
function EmptyTokenState() {
  return (
    <div className="zw-card p-8 text-center border-2 border-dashed border-teal-100">
      <div className="w-16 h-16 bg-teal-50 rounded-2xl flex items-center justify-center text-3xl mx-auto mb-4">🎫</div>
      <h3 className="font-bold text-slate-700 mb-1">No active token</h3>
      <p className="text-slate-400 text-sm mb-5">Book your spot at a nearby clinic or hospital</p>
      <Link href="/patient/book" className="zw-btn zw-btn-primary">
        Book a Token
      </Link>
    </div>
  );
}

function EmptyVisits() {
  return (
    <div className="px-5 py-10 text-center">
      <div className="text-3xl mb-2">📋</div>
      <p className="text-slate-500 font-medium">No past visits yet</p>
      <p className="text-slate-400 text-sm mt-1">Your visit history will appear here</p>
    </div>
  );
}

function VisitRow({ visit }: { visit: Visit }) {
  return (
    <Link href={`/patient/visits/${visit.id}`}
      className="flex items-center gap-4 px-5 py-4 hover:bg-slate-50 transition-colors">
      <div className="w-10 h-10 bg-slate-100 rounded-xl flex items-center justify-center text-slate-500 text-lg flex-shrink-0">
        {visit.completedAt ? "✅" : "⏳"}
      </div>
      <div className="flex-1 min-w-0">
        <p className="text-sm font-medium text-slate-700 truncate">Visit · {new Date(visit.createdAt).toLocaleDateString("en-IN", { day: "numeric", month: "short" })}</p>
        <p className="text-xs text-slate-400 mt-0.5">
          {visit.prescriptions.length > 0 ? `${visit.prescriptions.length} prescription(s)` : "No prescription"}
        </p>
      </div>
      <svg className="w-4 h-4 text-slate-300" fill="none" stroke="currentColor" viewBox="0 0 24 24">
        <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M9 5l7 7-7 7" />
      </svg>
    </Link>
  );
}

function getGreeting(): string {
  const h = new Date().getHours();
  if (h < 12) return "morning";
  if (h < 17) return "afternoon";
  return "evening";
}
