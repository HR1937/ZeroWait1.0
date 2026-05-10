"use client";
import { useEffect, useState, useCallback, useRef } from "react";
import { useParams, useRouter } from "next/navigation";
import { getSocket } from "@/lib/socket";
import { LiveDot, Badge } from "@/components/ui/Badge";
import { Skeleton } from "@/components/ui/Skeleton";
import { formatTime, waitLabel, queueStatusMeta } from "@/lib/utils";
import { cn } from "@/lib/utils";
import api from "@/lib/api";

interface QueueToken { tokenNo: number; status: string; tokenType: string; }
interface EWTEntry { estimatedMinutesFromNow: number; estimatedTimestamp: string | null; tokensAhead: number; }
interface EWTMap { [tokenNo: number]: EWTEntry; }

export default function LiveQueuePage() {
  const { tokenId } = useParams<{ tokenId: string }>();
  const router = useRouter();
  const [myToken, setMyToken] = useState<{ tokenNo: number; queueId: string; status: string; publicAccessCode: string } | null>(null);
  const [tokens, setTokens] = useState<QueueToken[]>([]);
  const [ewtMap, setEwtMap] = useState<EWTMap>({});
  const [queueStatus, setQueueStatus] = useState("ACTIVE");
  const [connected, setConnected] = useState(false);
  const [loading, setLoading] = useState(true);
  const listRef = useRef<HTMLDivElement>(null);
  const myRowRef = useRef<HTMLDivElement>(null);

  const loadMyToken = useCallback(async () => {
    try {
      // GET /tokens/:id/status
      await new Promise(r => setTimeout(r, 400));
      // Stub: set mock data
      setMyToken({ tokenNo: 12, queueId: "q1", status: "CONFIRMED", publicAccessCode: "A3F9B1" });
      setLoading(false);
    } catch { setLoading(false); }
  }, [tokenId]);

  useEffect(() => { loadMyToken(); }, [loadMyToken]);

  useEffect(() => {
    if (!myToken) return;
    const socket = getSocket();
    socket.on("connect", () => setConnected(true));
    socket.on("disconnect", () => setConnected(false));
    socket.emit("join:queue", myToken.queueId);

    socket.on("queue:snapshot", (data: { tokens: QueueToken[]; ewtMap: EWTMap }) => {
      setTokens(data.tokens ?? []);
      setEwtMap(data.ewtMap ?? {});
    });

    socket.on("queue:update", (data: { tokens?: QueueToken[]; ewtMap?: EWTMap; queueStatus?: string; queueId?: string }) => {
      if (data.queueId === myToken.queueId) {
        if (data.tokens) setTokens(data.tokens);
        if (data.ewtMap) setEwtMap(data.ewtMap);
        if (data.queueStatus) setQueueStatus(data.queueStatus);
      }
    });

    return () => { socket.off("queue:snapshot"); socket.off("queue:update"); };
  }, [myToken?.queueId]);

  // Scroll to my token when list loads
  useEffect(() => {
    if (tokens.length && myRowRef.current) {
      myRowRef.current.scrollIntoView({ behavior: "smooth", block: "center" });
    }
  }, [tokens.length]);

  const myEWT = myToken ? ewtMap[myToken.tokenNo] : null;
  const queueMeta = queueStatusMeta(queueStatus);
  const activeToken = tokens.find(t => t.status === "ACTIVE");

  return (
    <div className="min-h-screen bg-slate-50 flex flex-col">
      {/* Fixed Header */}
      <header className="zw-nav px-4 py-3.5 flex items-center gap-3">
        <button onClick={() => router.back()}
          className="w-8 h-8 flex items-center justify-center rounded-full hover:bg-slate-100 text-slate-400 transition-colors">
          <svg className="w-5 h-5" fill="none" stroke="currentColor" viewBox="0 0 24 24">
            <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M15 19l-7-7 7-7" />
          </svg>
        </button>
        <div className="flex-1">
          <h1 className="font-bold text-slate-800 text-base leading-tight">Live Queue</h1>
          <div className="flex items-center gap-2 mt-0.5">
            <span className={cn("zw-badge text-[10px]", queueMeta.color)}>{queueMeta.icon} {queueMeta.label}</span>
            {activeToken && <span className="text-xs text-slate-400">Now: #{activeToken.tokenNo}</span>}
          </div>
        </div>
        <LiveDot connected={connected} />
      </header>

      {/* My EWT Hero */}
      {loading ? (
        <div className="px-4 pt-4">
          <Skeleton className="h-32 rounded-2xl" />
        </div>
      ) : myToken && myEWT ? (
        <div className="px-4 pt-4">
          <MyEWTCard myToken={myToken} ewt={myEWT} />
        </div>
      ) : null}

      {/* Queue status banners */}
      <QueueStatusBanner status={queueStatus} />

      {/* Queue List */}
      <div className="flex-1 px-4 pt-4 pb-8 min-h-0">
        <div className="flex items-center justify-between mb-3">
          <p className="zw-label">Queue · {tokens.length} tokens</p>
          <p className="text-xs text-slate-400">Token numbers only — privacy protected</p>
        </div>

        {loading ? (
          <div className="space-y-2">
            {[...Array(6)].map((_, i) => <Skeleton key={i} className="h-14 rounded-xl" />)}
          </div>
        ) : (
          <div ref={listRef} className="zw-card overflow-hidden divide-y divide-slate-50">
            {tokens.length === 0 ? (
              <div className="py-12 text-center text-slate-400">
                <div className="text-3xl mb-2">🎉</div>
                <p className="font-medium">Queue is empty</p>
              </div>
            ) : tokens.map(t => {
              const isMe = myToken?.tokenNo === t.tokenNo;
              const tEWT = ewtMap[t.tokenNo];

              return (
                <div key={t.tokenNo} ref={isMe ? myRowRef : undefined}
                  className={cn(
                    "flex items-center px-4 py-3 transition-all queue-item-enter",
                    isMe && "bg-teal-50",
                    t.status === "ACTIVE" && "bg-green-50"
                  )}>
                  {/* Position indicator */}
                  <div className={cn(
                    "w-11 h-11 rounded-xl flex items-center justify-center font-bold text-sm mr-3 flex-shrink-0 transition-colors",
                    t.status === "ACTIVE" ? "bg-green-200 text-green-800"
                      : isMe ? "bg-teal-200 text-teal-800"
                      : "bg-slate-100 text-slate-500"
                  )}>
                    #{t.tokenNo}
                  </div>

                  {/* Labels */}
                  <div className="flex-1 min-w-0">
                    {t.status === "ACTIVE" && (
                      <p className="text-xs font-bold text-green-700">⚡ With doctor now</p>
                    )}
                    {isMe && t.status !== "ACTIVE" && (
                      <p className="text-xs font-bold text-teal-700">← Your token</p>
                    )}
                    {!isMe && t.status !== "ACTIVE" && (
                      <p className="text-xs text-slate-400">
                        {t.tokenType === "WALKIN" ? "Walk-in" : "Virtual"}
                      </p>
                    )}
                  </div>

                  {/* EWT */}
                  <div className="text-right">
                    {tEWT?.estimatedTimestamp && (
                      <p className="text-xs font-medium text-slate-600">
                        {formatTime(tEWT.estimatedTimestamp)}
                      </p>
                    )}
                    {tEWT && (
                      <p className={cn("text-[11px]", isMe ? "text-teal-600 font-semibold" : "text-slate-400")}>
                        {waitLabel(tEWT.estimatedMinutesFromNow)}
                      </p>
                    )}
                  </div>
                </div>
              );
            })}
          </div>
        )}
      </div>
    </div>
  );
}

// ── MY EWT HERO CARD ─────────────────────────────────────────────────────────
function MyEWTCard({ myToken, ewt }: { myToken: { tokenNo: number; status: string; publicAccessCode: string }; ewt: EWTEntry }) {
  const estTime = formatTime(ewt.estimatedTimestamp);
  const isClose = ewt.estimatedMinutesFromNow <= 15;

  return (
    <div className={cn(
      "rounded-2xl p-4 flex items-center gap-5",
      isClose ? "bg-gradient-to-r from-orange-500 to-orange-600 text-white" : "bg-gradient-to-r from-teal-500 to-teal-700 text-white"
    )}>
      <div className="text-center flex-shrink-0">
        <p className="text-xs font-bold opacity-75 uppercase tracking-wide">Your Token</p>
        <p className="text-5xl font-black leading-none mt-1">#{myToken.tokenNo}</p>
        <p className="text-xs opacity-60 mt-1 font-mono">{myToken.publicAccessCode}</p>
      </div>
      <div className="flex-1 space-y-2">
        <div className="flex items-center justify-between">
          <span className="text-xs opacity-75">People ahead</span>
          <span className="font-bold">{ewt.tokensAhead}</span>
        </div>
        <div className="flex items-center justify-between">
          <span className="text-xs opacity-75">Est. time</span>
          <span className="font-bold">{estTime}</span>
        </div>
        <div className="flex items-center justify-between">
          <span className="text-xs opacity-75">Wait</span>
          <span className="font-black text-lg">{waitLabel(ewt.estimatedMinutesFromNow)}</span>
        </div>
        {isClose && (
          <div className="mt-1 text-xs bg-white/20 rounded-lg px-2.5 py-1.5 font-medium">
            🚗 Time to head to the hospital!
          </div>
        )}
      </div>
    </div>
  );
}

// ── QUEUE STATUS BANNER ───────────────────────────────────────────────────────
function QueueStatusBanner({ status }: { status: string }) {
  const banners: Record<string, { bg: string; icon: string; msg: string }> = {
    PAUSED:    { bg: "bg-amber-50 border-amber-200",  icon: "⏸️", msg: "Queue is paused. Your position is held." },
    EMERGENCY: { bg: "bg-orange-50 border-orange-200", icon: "🚨", msg: "Emergency consultation underway. Times may shift." },
    DELAYED:   { bg: "bg-orange-50 border-orange-200", icon: "⚠️", msg: "Slight delay. Updated times shown below." },
  };
  const b = banners[status];
  if (!b) return null;

  return (
    <div className={cn("mx-4 mt-3 border rounded-xl px-4 py-2.5 flex items-center gap-2.5", b.bg)}>
      <span className="text-lg">{b.icon}</span>
      <p className="text-sm text-slate-600">{b.msg}</p>
    </div>
  );
}
