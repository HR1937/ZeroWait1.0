"use client";
import { useEffect, useState, useRef, useCallback } from "react";
import { getSocket } from "@/lib/socket";
import { LiveDot } from "@/components/ui/Badge";
import { Button } from "@/components/ui/Button";
import { Skeleton } from "@/components/ui/Skeleton";
import { cn, formatTime, waitLabel } from "@/lib/utils";
import api from "@/lib/api";
import Link from "next/link";

interface Token {
  id: string; tokenNo: number; status: string; purpose?: string;
  patient: { user: { name: string; phone?: string } };
  issuedAt: string; calledAt?: string;
}
interface Queue {
  id: string; status: string; tokens: Token[];
  doctor: { id: string; user: { name: string }; defaultAvgConsultMins: number };
  department: { name: string };
}

export default function DoctorDashboard() {
  const [queue, setQueue] = useState<Queue | null>(null);
  const [connected, setConnected] = useState(false);
  const [loading, setLoading] = useState(true);
  const [completing, setCompleting] = useState(false);
  const [calling, setCalling] = useState(false);
  const [noShowing, setNoShowing] = useState(false);
  const [ewt, setEwt] = useState<number | null>(null);
  const startedAt = useRef<Date | null>(null);
  const [elapsed, setElapsed] = useState(0);

  const loadQueue = useCallback(async () => {
    try {
      const { data } = await api.get("/queues/today");
      const myQ = data.data?.[0];
      if (myQ) {
        const { data: qData } = await api.get(`/queues/${myQ.id}`);
        setQueue(qData.data);
      } else {
        setQueue(null);
      }
    } catch { /* noop */ }
    finally { setLoading(false); }
  }, []);

  useEffect(() => {
    loadQueue();
    const socket = getSocket();
    socket.on("connect", () => setConnected(true));
    socket.on("disconnect", () => setConnected(false));
    socket.on("queue:update", loadQueue);
    return () => { socket.off("queue:update", loadQueue); };
  }, [loadQueue]);

  const activeToken = queue?.tokens.find(t => t.status === "ACTIVE");
  const confirmedTokens = queue?.tokens.filter(t => t.status === "CONFIRMED") ?? [];
  const nextToken = confirmedTokens[0];

  // Fetch EWT for next patient
  useEffect(() => {
    if (!queue || !nextToken) { setEwt(null); return; }
    api.get(`/tokens/ewt/${queue.id}/${nextToken.tokenNo}`)
      .then(({ data }) => setEwt(data.data?.estimatedWaitMins ?? null))
      .catch(() => setEwt(null));
  }, [queue?.id, nextToken?.tokenNo]);

  // Elapsed timer
  useEffect(() => {
    if (!activeToken) { setElapsed(0); return; }
    startedAt.current = activeToken.calledAt ? new Date(activeToken.calledAt) : new Date();
    const t = setInterval(() => {
      setElapsed(Math.floor((Date.now() - (startedAt.current?.getTime() ?? Date.now())) / 1000));
    }, 1000);
    return () => clearInterval(t);
  }, [queue?.id, activeToken?.id]);

  const elapsedStr = elapsed >= 60 ? `${Math.floor(elapsed / 60)}m ${elapsed % 60}s` : `${elapsed}s`;
  const avgSecs = (queue?.doctor.defaultAvgConsultMins ?? 10) * 60;

  async function callNext() {
    if (!queue || !nextToken) return;
    setCalling(true);
    try {
      await api.patch(`/tokens/${queue.id}/call/${nextToken.tokenNo}`);
      await loadQueue();
    } finally { setCalling(false); }
  }

  async function markComplete() {
    if (!queue || !activeToken) return;
    setCompleting(true);
    try {
      await api.patch(`/tokens/${queue.id}/complete/${activeToken.tokenNo}`);
      await loadQueue(); setElapsed(0);
    } finally { setCompleting(false); }
  }

  async function markNoShow() {
    if (!queue || !activeToken) return;
    setNoShowing(true);
    try {
      await api.patch(`/tokens/${queue.id}/no-show/${activeToken.tokenNo}`);
      await loadQueue();
    } finally { setNoShowing(false); }
  }

  return (
    <div className="h-screen bg-slate-50 flex overflow-hidden">
      {/* LEFT: Current Patient */}
      <main className="flex-1 flex flex-col overflow-hidden bg-slate-100">
        <header className="zw-nav px-6 py-4 flex items-center justify-between flex-shrink-0 border-b border-slate-200 bg-white shadow-sm">
          <div className="flex items-center gap-4">
            <div className="w-10 h-10 bg-teal-50 rounded-xl border border-teal-100 flex items-center justify-center text-teal-700 font-bold text-base shadow-sm">ZW</div>
            <div className="flex flex-col">
              <span className="font-extrabold text-slate-800 text-base tracking-tight leading-none">Clinical Terminal</span>
              {queue && <span className="text-[11px] font-semibold uppercase tracking-wider text-teal-600 mt-1">{queue.department.name}</span>}
            </div>
          </div>
          <div className="flex items-center gap-4">
            <div className="hidden sm:flex items-center gap-2 bg-slate-50 border border-slate-200 px-3 py-1.5 rounded-lg text-xs font-semibold text-slate-500">
              <LiveDot connected={connected} />
              <span className="uppercase tracking-widest text-[10px]">Sync Active</span>
            </div>
            {queue && (
              <span className={cn("px-3 py-1.5 rounded-lg text-[10px] font-bold uppercase tracking-widest border",
                queue.status === "ACTIVE" ? "bg-teal-50 text-teal-700 border-teal-200" : "bg-amber-50 text-amber-700 border-amber-200")}>
                {queue.status}
              </span>
            )}
          </div>
        </header>

        <div className="flex-1 overflow-y-auto p-6 space-y-6">
          {/* Current patient panel */}
          <div className="zw-card overflow-hidden shadow-sm border-slate-200">
            <div className="h-2 bg-slate-800" />
            <div className="p-6 sm:p-8">
              <div className="flex items-center justify-between mb-6 pb-4 border-b border-slate-100">
                <p className="text-xs font-bold uppercase tracking-widest text-slate-400">Active Consultation</p>
                {activeToken && (
                  <div className="flex items-center gap-2 bg-slate-50 px-3 py-1.5 rounded-lg border border-slate-200">
                    <span className="text-[10px] font-bold uppercase tracking-widest text-slate-400">Duration</span>
                    <span className={cn("text-sm font-bold font-mono",
                      elapsed > avgSecs ? "text-red-600" : "text-slate-700")}>
                      {elapsedStr}
                    </span>
                  </div>
                )}
              </div>

              {loading ? <Skeleton className="h-40" />
                : activeToken ? (
                  <ActivePatient token={activeToken} onComplete={markComplete} completing={completing}
                    onNoShow={markNoShow} noShowing={noShowing} />
                ) : nextToken ? (
                  <ReadyToCall token={nextToken} onCall={callNext} calling={calling} ewt={ewt} />
                ) : <QueueEmpty />}
            </div>
          </div>

          {/* Next up preview */}
          {confirmedTokens.length > (activeToken ? 1 : 0) && (
            <div className="zw-card p-4">
              <p className="zw-label mb-3">Next up</p>
              <div className="space-y-2">
                {confirmedTokens.slice(activeToken ? 0 : 1, activeToken ? 3 : 4).map((t, i) => (
                  <div key={t.id} className={cn(
                    "flex items-center gap-3 py-2.5 px-3 rounded-xl transition-colors",
                    i === 0 && !activeToken ? "bg-teal-50" : "bg-slate-50"
                  )}>
                    <div className={cn("w-9 h-9 rounded-xl flex items-center justify-center font-bold text-sm",
                      i === 0 && !activeToken ? "bg-teal-200 text-teal-800" : "bg-slate-200 text-slate-500")}>
                      #{t.tokenNo}
                    </div>
                    <div className="flex-1 min-w-0">
                      <p className="text-sm font-semibold text-slate-700 truncate">{t.patient?.user?.name ?? "—"}</p>
                      {t.purpose && <p className="text-xs text-slate-400 truncate">{t.purpose}</p>}
                    </div>
                    <span className="text-xs text-slate-400 flex-shrink-0">{formatTime(t.issuedAt)}</span>
                  </div>
                ))}
              </div>
            </div>
          )}
        </div>
      </main>

      {/* RIGHT: Full queue */}
      <aside className="w-56 bg-white border-l border-slate-100 flex-col hidden lg:flex">
        <div className="px-4 py-3.5 border-b border-slate-100 flex-shrink-0">
          <p className="font-semibold text-slate-700 text-sm">Queue</p>
          <p className="text-xs text-slate-400">{confirmedTokens.length} waiting</p>
        </div>
        <div className="flex-1 overflow-y-auto py-2">
          {confirmedTokens.length === 0 ? (
            <div className="py-8 text-center text-slate-400 text-xs">Queue clear ✓</div>
          ) : confirmedTokens.map((t, i) => (
            <div key={t.id} className={cn("flex items-center gap-3 px-4 py-2.5", i === 0 && "bg-teal-50")}>
              <span className={cn("w-8 h-8 rounded-lg flex items-center justify-center text-xs font-bold flex-shrink-0",
                i === 0 ? "bg-teal-200 text-teal-800" : "bg-slate-100 text-slate-500")}>
                #{t.tokenNo}
              </span>
              <div className="flex-1 min-w-0">
                <p className="text-xs font-semibold text-slate-700 truncate">{t.patient?.user?.name ?? "—"}</p>
                <p className="text-[11px] text-slate-400">{i === 0 ? "Next up" : `${i} ahead`}</p>
              </div>
            </div>
          ))}
        </div>
        <div className="p-4 border-t border-slate-100 flex-shrink-0">
          <Link href="/doctor/prescription" className="zw-btn zw-btn-ghost zw-btn-sm zw-btn-full">
            📝 New Prescription
          </Link>
        </div>
      </aside>
    </div>
  );
}

function ActivePatient({ token, onComplete, completing, onNoShow, noShowing }: {
  token: Token; onComplete: () => void; completing: boolean;
  onNoShow: () => void; noShowing: boolean;
}) {
  return (
    <div>
      <div className="flex items-center gap-4 mb-5">
        <div className="w-16 h-16 bg-gradient-to-br from-green-400 to-teal-500 rounded-2xl flex items-center justify-center text-white text-2xl font-black">
          #{token.tokenNo}
        </div>
        <div>
          <p className="text-2xl font-bold text-slate-800">{token.patient?.user?.name ?? "—"}</p>
          {token.patient?.user?.phone && (
            <a href={`tel:${token.patient.user.phone}`} className="text-sm text-teal-600 hover:underline">
              {token.patient.user.phone}
            </a>
          )}
        </div>
      </div>
      {token.purpose && (
        <div className="bg-blue-50 border border-blue-100 rounded-xl p-4 mb-4">
          <p className="text-xs font-bold text-blue-600 uppercase tracking-wide mb-1">Chief complaint</p>
          <p className="text-sm text-slate-700 leading-relaxed">{token.purpose}</p>
        </div>
      )}
      <div className="flex gap-2">
        <Button full size="lg" onClick={onComplete} loading={completing}>✓ Consultation Done</Button>
        <button onClick={onNoShow} disabled={noShowing}
          className="zw-btn zw-btn-ghost flex-shrink-0 px-3.5 text-amber-600 hover:bg-amber-50"
          title="Mark no-show">
          {noShowing ? "…" : "👻"}
        </button>
        <Link href={`/doctor/prescription?tokenId=${token.id}`}
          className="zw-btn zw-btn-ghost flex-shrink-0 px-3.5">📝</Link>
      </div>
    </div>
  );
}

function ReadyToCall({ token, onCall, calling, ewt }: {
  token: Token; onCall: () => void; calling: boolean; ewt: number | null;
}) {
  return (
    <div className="text-center py-4">
      <div className="w-20 h-20 bg-teal-100 rounded-2xl flex items-center justify-center mx-auto mb-4 text-3xl font-black text-teal-600">
        #{token.tokenNo}
      </div>
      <p className="text-xl font-bold text-slate-800 mb-1">{token.patient?.user?.name ?? "—"}</p>
      {token.purpose && <p className="text-sm text-slate-500 mb-2 max-w-xs mx-auto">{token.purpose}</p>}
      {ewt !== null && (
        <p className="text-xs text-slate-400 mb-4">EWT: {waitLabel(ewt)}</p>
      )}
      <Button size="lg" onClick={onCall} loading={calling}>📣 Call Patient #{token.tokenNo}</Button>
    </div>
  );
}

function QueueEmpty() {
  return (
    <div className="text-center py-10">
      <div className="text-5xl mb-3">🎉</div>
      <p className="text-xl font-bold text-slate-700 mb-1">Queue is clear!</p>
      <p className="text-slate-400 text-sm">No more patients waiting today</p>
    </div>
  );
}
