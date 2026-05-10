"use client";
import { useEffect, useState, useCallback, useRef } from "react";
import { getSocket } from "@/lib/socket";
import { LiveDot } from "@/components/ui/Badge";
import { Button } from "@/components/ui/Button";
import { Skeleton } from "@/components/ui/Skeleton";
import { queueStatusMeta, formatTime } from "@/lib/utils";
import { cn } from "@/lib/utils";
import api from "@/lib/api";

interface Queue {
  id: string; status: string;
  doctor: { user: { name: string }; department?: { name: string } };
  _count: { tokens: number };
}
interface PendingRequest {
  id: string; tokenNo?: number; status: string; purpose?: string; urgency?: string;
  patient: { user: { name: string; phone?: string } };
  issuedAt: string;
  queue?: { doctor: { user: { name: string } }; department?: { name: string } };
}
type SideTab = "requests" | "walkin" | "queues";

export default function ReceptionistDashboard() {
  const [queues, setQueues] = useState<Queue[]>([]);
  const [requests, setRequests] = useState<PendingRequest[]>([]);
  const [activeTab, setActiveTab] = useState<SideTab>("requests");
  const [connected, setConnected] = useState(false);
  const [loading, setLoading] = useState(true);
  const [emergencyModal, setEmergencyModal] = useState<string | null>(null);
  const [approvalModal, setApprovalModal] = useState<PendingRequest | null>(null);
  const searchRef = useRef<HTMLInputElement>(null);

  const loadData = useCallback(async () => {
    try {
      const hospitalId = localStorage.getItem("hospitalId");
      const [queuesRes, pendingRes] = await Promise.all([
        api.get("/queues/today"),
        hospitalId ? api.get(`/tokens/hospital/${hospitalId}/pending`) : Promise.resolve({ data: { data: [] } }),
      ]);
      setQueues(queuesRes.data.data ?? []);
      setRequests(pendingRes.data.data ?? []);
    } catch { /* noop */ }
    finally { setLoading(false); }
  }, []);

  useEffect(() => {
    loadData();
    const socket = getSocket();
    socket.on("connect", () => setConnected(true));
    socket.on("disconnect", () => setConnected(false));
    const hospitalId = localStorage.getItem("hospitalId");
    if (hospitalId) {
      socket.emit("join:hospital", hospitalId);
      socket.on("hospital:update", loadData);
      socket.on("queue:update", loadData);
    }
    const handler = (e: KeyboardEvent) => {
      if (e.target instanceof HTMLInputElement || e.target instanceof HTMLTextAreaElement) return;
      if (e.key === "n" || e.key === "N") setActiveTab("walkin");
      if (e.key === "e" || e.key === "E") setEmergencyModal(queues[0]?.id ?? null);
      if (e.key === "/") { e.preventDefault(); searchRef.current?.focus(); }
    };
    document.addEventListener("keydown", handler);
    return () => {
      document.removeEventListener("keydown", handler);
      socket.off("hospital:update", loadData);
      socket.off("queue:update", loadData);
    };
  }, [loadData, queues]);

  async function updateQueueStatus(queueId: string, status: string) {
    await api.patch(`/queues/${queueId}/status`, { status });
    loadData();
  }

  async function declineRequest(tokenId: string) {
    try {
      await api.patch(`/tokens/${tokenId}/decline`);
      setRequests(prev => prev.filter(r => r.id !== tokenId));
    } catch { /* noop */ }
  }

  const urgencyColor = (u?: string) => u === "emergency" ? "text-red-600" : u === "urgent" ? "text-orange-600" : "text-slate-400";
  const urgencyIcon  = (u?: string) => u === "emergency" ? "🔴" : u === "urgent" ? "🟠" : "🟡";

  return (
    <div className="h-screen bg-slate-50 flex overflow-hidden">
      {/* LEFT SIDEBAR */}
      <aside className="w-14 md:w-56 bg-slate-900 border-r border-slate-800 flex flex-col py-4 px-2 md:px-3 flex-shrink-0 text-slate-300">
        <div className="flex items-center gap-3 px-1 md:px-2 mb-6">
          <div className="w-8 h-8 bg-teal-500 rounded-lg flex items-center justify-center text-white font-black text-sm flex-shrink-0 shadow-sm">ZW</div>
          <div className="hidden md:flex flex-col">
            <span className="font-bold text-white text-sm tracking-tight leading-tight">Reception</span>
            <span className="text-[10px] uppercase tracking-widest text-slate-500 font-semibold">Terminal</span>
          </div>
        </div>
        <div className="hidden md:flex items-center gap-2 mb-6 px-2 bg-slate-800/50 py-1.5 rounded-lg border border-slate-700/50">
          <LiveDot connected={connected} />
          <span className="text-[10px] uppercase tracking-widest font-semibold text-slate-400">System Link</span>
        </div>
        <nav className="flex flex-col gap-1.5 flex-1">
          {([
            { id: "requests", icon: "📥", label: "Requests", count: requests.length },
            { id: "walkin",   icon: "🚶", label: "Walk-In",  count: 0 },
            { id: "queues",   icon: "📊", label: "Queues",   count: queues.length },
          ] as const).map(item => (
            <button key={item.id} onClick={() => setActiveTab(item.id)}
              className={cn("flex items-center gap-3 px-3 py-2.5 rounded-xl text-sm transition-all font-medium",
                activeTab === item.id ? "bg-teal-500/10 text-teal-400 border border-teal-500/20" : "text-slate-400 hover:bg-slate-800 hover:text-slate-200 border border-transparent")}>
              <span className="text-lg flex-shrink-0 opacity-80">{item.icon}</span>
              <span className="hidden md:block flex-1 text-left">{item.label}</span>
              {item.count > 0 && (
                <span className={cn("text-[10px] font-bold px-2 py-0.5 rounded-full hidden md:flex items-center justify-center",
                  item.id === "requests" ? "bg-red-500/20 text-red-400 border border-red-500/30" : "bg-slate-800 text-slate-300 border border-slate-700")}>
                  {item.count}
                </span>
              )}
            </button>
          ))}
        </nav>
        <button onClick={() => setEmergencyModal(queues[0]?.id ?? null)}
          className="flex items-center gap-3 px-3 py-2.5 rounded-xl text-sm font-medium border transition-colors mt-2 text-red-400 bg-red-500/10 border-red-500/20 hover:bg-red-500/20">
          <span className="text-lg flex-shrink-0 opacity-80">🚨</span>
          <span className="hidden md:block flex-1 text-left">Emergency Override</span>
          <span className="hidden md:block text-[10px] font-bold bg-red-500/20 px-1.5 rounded border border-red-500/30 text-red-400 ml-auto">E</span>
        </button>
        <div className="hidden md:block mt-4 px-3 border-t border-slate-800 pt-4">
          <p className="text-[10px] uppercase tracking-widest text-slate-500 font-semibold mb-2">Shortcuts</p>
          <div className="grid grid-cols-2 gap-2 text-[10px] font-medium text-slate-400">
            <div className="flex items-center gap-1.5"><span className="px-1.5 py-0.5 bg-slate-800 rounded border border-slate-700 text-slate-300">N</span> Walk-in</div>
            <div className="flex items-center gap-1.5"><span className="px-1.5 py-0.5 bg-slate-800 rounded border border-slate-700 text-slate-300">E</span> Emerg.</div>
            <div className="flex items-center gap-1.5 col-span-2 mt-1"><span className="px-1.5 py-0.5 bg-slate-800 rounded border border-slate-700 text-slate-300">/</span> Search</div>
          </div>
        </div>
      </aside>

      {/* MAIN PANEL */}
      <main className="flex-1 flex flex-col min-w-0 overflow-hidden bg-slate-50">
        <div className="bg-white border-b border-slate-200 px-6 py-4 flex items-center gap-4 flex-shrink-0 shadow-sm relative z-10">
          <div className="relative max-w-sm w-full">
            <span className="absolute left-3 top-1/2 -translate-y-1/2 text-slate-400 text-sm">🔍</span>
            <input ref={searchRef} type="search" placeholder="Search patient or token… (press /)"
              className="w-full border border-slate-200 rounded-lg pl-9 pr-4 py-2 text-sm text-slate-800 focus:outline-none focus:border-teal-500 focus:ring-1 focus:ring-teal-500 transition-all shadow-sm" />
          </div>
          <div className="flex-1" />
          <div className="flex flex-col items-end">
            <span className="text-[10px] uppercase tracking-widest font-semibold text-slate-400 leading-none mb-1">System Clock</span>
            <span className="text-xs font-bold text-slate-700">
              {new Date().toLocaleDateString("en-IN", { weekday: "short", day: "numeric", month: "short" })}
            </span>
          </div>
        </div>

        <div className="flex-1 overflow-y-auto p-4 space-y-4">
          {/* Queue overview */}
          <div>
            <p className="zw-label mb-3">Today's queues</p>
            <div className="grid grid-cols-1 sm:grid-cols-2 xl:grid-cols-3 gap-3">
              {loading ? [1,2].map(i => <Skeleton key={i} className="h-32 rounded-2xl" />)
                : queues.length > 0 ? queues.map(q => (
                    <QueueCard key={q.id} queue={q} onStatus={updateQueueStatus} onEmergency={setEmergencyModal} />
                  )) : (
                    <div className="col-span-3 zw-card p-6 text-center text-slate-400">
                      <p>No queues for today — ask a doctor to create their queue</p>
                    </div>
                  )}
            </div>
          </div>

          {activeTab === "requests" && (
            <div>
              <p className="zw-label mb-3">Pending requests {requests.length > 0 && `(${requests.length})`}</p>
              {requests.length === 0 ? (
                <div className="zw-card p-8 text-center">
                  <div className="text-3xl mb-2">✅</div>
                  <p className="font-semibold text-slate-600">All clear!</p>
                  <p className="text-sm text-slate-400 mt-1">No pending requests right now</p>
                </div>
              ) : (
                <div className="space-y-3">
                  {requests.map(r => (
                    <RequestCard key={r.id} request={r} queues={queues}
                      onApprove={() => setApprovalModal(r)}
                      onDecline={() => declineRequest(r.id)}
                      urgencyIcon={urgencyIcon} urgencyColor={urgencyColor} />
                  ))}
                </div>
              )}
            </div>
          )}

          {activeTab === "walkin" && <WalkInForm queues={queues} onSuccess={loadData} />}

          {activeTab === "queues" && (
            <div>
              <p className="zw-label mb-3">All today's queues</p>
              <div className="space-y-3">
                {queues.map(q => (
                  <div key={q.id} className="zw-card p-4 flex items-center gap-4">
                    <div className="flex-1">
                      <p className="font-semibold text-slate-800">{q.doctor.user.name}</p>
                      <p className="text-xs text-slate-400">{q._count.tokens} tokens · {q.doctor.department?.name ?? "General"}</p>
                    </div>
                    <span className={cn("zw-badge text-[10px]", queueStatusMeta(q.status).color)}>
                      {queueStatusMeta(q.status).icon} {queueStatusMeta(q.status).label}
                    </span>
                  </div>
                ))}
              </div>
            </div>
          )}
        </div>
      </main>

      {emergencyModal && (
        <EmergencyModal queueId={emergencyModal} queues={queues}
          onClose={() => setEmergencyModal(null)} onSuccess={loadData} />
      )}
      {approvalModal && (
        <ApprovalModal request={approvalModal} queues={queues}
          onClose={() => setApprovalModal(null)}
          onSuccess={() => { setApprovalModal(null); loadData(); }} />
      )}
    </div>
  );
}

// ── QUEUE CARD ────────────────────────────────────────────────────────────────
function QueueCard({ queue, onStatus, onEmergency }: {
  queue: Queue; onStatus: (id: string, s: string) => void; onEmergency: (id: string) => void;
}) {
  const meta = queueStatusMeta(queue.status);
  const transitions: Record<string, string> = { ACTIVE: "PAUSED", PAUSED: "ACTIVE", EMERGENCY: "ACTIVE" };
  return (
    <div className="zw-card p-4">
      <div className="flex items-start justify-between mb-3">
        <div>
          <p className="font-semibold text-slate-800 text-sm">{queue.doctor.user.name}</p>
          <p className="text-xs text-slate-400 mt-0.5">{queue.doctor.department?.name ?? "General"}</p>
        </div>
        <span className={cn("zw-badge text-[10px]", meta.color)}>{meta.icon} {meta.label}</span>
      </div>
      <div className="flex items-end justify-between">
        <div>
          <p className="text-4xl font-black text-slate-800">{queue._count.tokens}</p>
          <p className="text-xs text-slate-400">in queue</p>
        </div>
        <div className="flex gap-2">
          {transitions[queue.status] && (
            <button onClick={() => onStatus(queue.id, transitions[queue.status])}
              className={cn("zw-btn zw-btn-sm", queue.status === "ACTIVE" ? "zw-btn-ghost" : "zw-btn-primary")}>
              {queue.status === "ACTIVE" ? "⏸ Pause" : "▶ Resume"}
            </button>
          )}
          <button onClick={() => onEmergency(queue.id)} className="zw-btn zw-btn-sm zw-btn-danger">🚨</button>
        </div>
      </div>
    </div>
  );
}

// ── REQUEST CARD ──────────────────────────────────────────────────────────────
function RequestCard({ request, queues, onApprove, onDecline, urgencyIcon, urgencyColor }: {
  request: PendingRequest; queues: Queue[]; onApprove: () => void; onDecline: () => void;
  urgencyIcon: (u?: string) => string; urgencyColor: (u?: string) => string;
}) {
  const [expanded, setExpanded] = useState(false);
  return (
    <div className="zw-card p-4 animate-fadeIn">
      <div className="flex items-start gap-3">
        <div className="w-10 h-10 bg-slate-100 rounded-xl flex items-center justify-center text-lg flex-shrink-0">👤</div>
        <div className="flex-1 min-w-0">
          <div className="flex items-center gap-2 mb-0.5">
            <p className="font-semibold text-slate-800 text-sm">{request.patient.user.name}</p>
            <span className={cn("text-xs", urgencyColor(request.urgency))}>
              {urgencyIcon(request.urgency)} {request.urgency}
            </span>
          </div>
          {request.patient.user.phone && (
            <a href={`tel:${request.patient.user.phone}`} className="text-xs text-teal-600 hover:underline">
              📞 {request.patient.user.phone}
            </a>
          )}
          {request.queue && (
            <p className="text-xs text-slate-400 mt-0.5">
              → {request.queue.doctor.user.name} · {request.queue.department?.name ?? "General"}
            </p>
          )}
          {request.purpose && (
            <button onClick={() => setExpanded(e => !e)} className="block mt-1">
              <p className={cn("text-xs text-slate-500 text-left transition-all", !expanded && "line-clamp-1")}>
                {request.purpose}
              </p>
            </button>
          )}
        </div>
        <div className="flex-shrink-0 text-xs text-slate-300">{formatTime(request.issuedAt)}</div>
      </div>
      <div className="flex gap-2 mt-3">
        <Button size="sm" full onClick={onApprove}>Assign & Approve</Button>
        <button onClick={onDecline} className="zw-btn zw-btn-sm zw-btn-danger">Decline</button>
      </div>
    </div>
  );
}

// ── WALK-IN FORM ──────────────────────────────────────────────────────────────
function WalkInForm({ queues, onSuccess }: { queues: Queue[]; onSuccess: () => void }) {
  const [name, setName] = useState("");
  const [phone, setPhone] = useState("");
  const [queueId, setQueueId] = useState(queues[0]?.id ?? "");
  const [purpose, setPurpose] = useState("");
  const [loading, setLoading] = useState(false);
  const [success, setSuccess] = useState<{ tokenNo: number; name: string } | null>(null);
  const nameRef = useRef<HTMLInputElement>(null);

  useEffect(() => { nameRef.current?.focus(); }, []);
  // Keep queueId in sync if queues load after mount
  useEffect(() => { if (!queueId && queues[0]?.id) setQueueId(queues[0].id); }, [queues, queueId]);

  async function submit(e: React.FormEvent) {
    e.preventDefault(); setLoading(true);
    try {
      const { data } = await api.post("/tokens", {
        queueId,
        tokenType: "WALKIN",
        purpose: purpose.trim() || undefined,
      });
      const tokenNo = data.data?.tokenNo ?? data.data?.token?.tokenNo;
      setSuccess({ tokenNo, name });
      setName(""); setPhone(""); setPurpose("");
      onSuccess();
      setTimeout(() => setSuccess(null), 5000);
      nameRef.current?.focus();
    } catch { /* noop */ }
    finally { setLoading(false); }
  }

  return (
    <div className="max-w-md">
      <p className="zw-label mb-4">New walk-in patient</p>
      {success && (
        <div className="bg-green-50 border border-green-200 rounded-xl px-4 py-3 mb-4 flex items-center gap-3 animate-fadeIn">
          <div className="w-10 h-10 bg-green-500 rounded-xl flex items-center justify-center text-white font-black text-lg flex-shrink-0">
            #{success.tokenNo}
          </div>
          <div>
            <p className="text-sm font-bold text-green-800">Token issued for {success.name}</p>
            <p className="text-xs text-green-600">Hand token #{success.tokenNo} to the patient</p>
          </div>
        </div>
      )}
      <form onSubmit={submit} className="zw-card p-5 space-y-4">
        <div className="grid grid-cols-2 gap-3">
          <div>
            <label className="zw-label mb-1.5 block">Name *</label>
            <input ref={nameRef} value={name} onChange={e => setName(e.target.value)} required className="zw-input" placeholder="Full name" />
          </div>
          <div>
            <label className="zw-label mb-1.5 block">Mobile</label>
            <input value={phone} onChange={e => setPhone(e.target.value)} className="zw-input" placeholder="10-digit" inputMode="numeric" />
          </div>
        </div>
        <div>
          <label className="zw-label mb-1.5 block">Assign to queue *</label>
          <select value={queueId} onChange={e => setQueueId(e.target.value)} required className="zw-input">
            <option value="">Select doctor…</option>
            {queues.map(q => <option key={q.id} value={q.id}>{q.doctor.user.name} ({q._count.tokens} ahead)</option>)}
          </select>
        </div>
        <div>
          <label className="zw-label mb-1.5 block">Symptoms <span className="text-slate-300">(optional)</span></label>
          <textarea value={purpose} onChange={e => setPurpose(e.target.value)} rows={2}
            className="zw-input resize-none" placeholder="Brief description…" />
        </div>
        <Button type="submit" full loading={loading}>Issue Walk-in Token</Button>
      </form>
    </div>
  );
}

// ── EMERGENCY MODAL ───────────────────────────────────────────────────────────
function EmergencyModal({ queueId, queues, onClose, onSuccess }: {
  queueId: string; queues: Queue[]; onClose: () => void; onSuccess: () => void;
}) {
  const [reason, setReason] = useState("");
  const [mins, setMins] = useState(15);
  const [selectedId, setSelectedId] = useState(queueId);
  const [loading, setLoading] = useState(false);

  async function apply() {
    if (!reason.trim()) return;
    setLoading(true);
    try {
      await api.post(`/queues/${selectedId}/emergency-delay`, { reason, delayMins: mins });
      onSuccess(); onClose();
    } finally { setLoading(false); }
  }

  return (
    <Modal onClose={onClose} title="🚨 Emergency Delay">
      <div className="space-y-4">
        {queues.length > 1 && (
          <div>
            <label className="zw-label mb-1.5 block">Queue</label>
            <select value={selectedId} onChange={e => setSelectedId(e.target.value)} className="zw-input">
              {queues.map(q => <option key={q.id} value={q.id}>{q.doctor.user.name}</option>)}
            </select>
          </div>
        )}
        <div>
          <label className="zw-label mb-1.5 block">Reason *</label>
          <input value={reason} onChange={e => setReason(e.target.value)} autoFocus
            className="zw-input" placeholder="e.g. Emergency surgery…" />
        </div>
        <div>
          <label className="zw-label mb-2 block">Delay · {mins} minutes</label>
          <div className="flex flex-wrap gap-2 mb-3">
            {[5,10,15,20,30,45,60].map(p => (
              <button key={p} onClick={() => setMins(p)}
                className={cn("px-3 py-1.5 rounded-lg text-xs font-semibold border transition-all",
                  mins === p ? "bg-red-600 text-white border-red-600" : "border-slate-200 text-slate-600 hover:border-slate-300")}>
                {p}m
              </button>
            ))}
          </div>
          <input type="range" min={5} max={120} step={5} value={mins}
            onChange={e => setMins(Number(e.target.value))} className="w-full accent-red-500" />
        </div>
        <div className="flex gap-3 pt-2">
          <button onClick={onClose} className="zw-btn zw-btn-ghost flex-1">Cancel</button>
          <Button variant="danger" full loading={loading} onClick={apply} disabled={!reason.trim()}>
            Apply Delay
          </Button>
        </div>
      </div>
    </Modal>
  );
}

// ── APPROVAL MODAL ────────────────────────────────────────────────────────────
function ApprovalModal({ request, queues, onClose, onSuccess }: {
  request: PendingRequest; queues: Queue[]; onClose: () => void; onSuccess: () => void;
}) {
  const [queueId, setQueueId] = useState(queues[0]?.id ?? "");
  const [consultFee, setConsultFee] = useState("0");
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState("");

  async function approve() {
    setLoading(true); setError("");
    try {
      const { data } = await api.patch(`/tokens/${request.id}/approve`, {
        queueId,
        consultationFee: Number(consultFee),
      });
      if (data.data?.paymentRequired) {
        // Payment link sent — token is AWAITING_PAYMENT
        onSuccess();
      } else {
        onSuccess();
      }
    } catch (err: unknown) {
      setError((err as { response?: { data?: { error?: string } } }).response?.data?.error ?? "Failed to approve");
    } finally { setLoading(false); }
  }

  return (
    <Modal onClose={onClose} title="Assign & Approve">
      <div className="space-y-4">
        {error && <div className="bg-red-50 border border-red-200 rounded-xl px-3 py-2 text-xs text-red-600">{error}</div>}
        <div className="bg-slate-50 rounded-xl p-3">
          <p className="font-semibold text-slate-800">{request.patient.user.name}</p>
          {request.purpose && <p className="text-xs text-slate-500 mt-1 line-clamp-2">{request.purpose}</p>}
        </div>
        <div>
          <label className="zw-label mb-1.5 block">Assign to doctor</label>
          <select value={queueId} onChange={e => setQueueId(e.target.value)} className="zw-input">
            {queues.map(q => <option key={q.id} value={q.id}>{q.doctor.user.name} ({q._count.tokens} ahead)</option>)}
          </select>
        </div>
        <div>
          <label className="zw-label mb-1.5 block">Consultation fee (₹)</label>
          <input type="number" min="0" value={consultFee} onChange={e => setConsultFee(e.target.value)}
            className="zw-input" placeholder="0 = offline payment" />
        </div>
        <div className="bg-teal-50 border border-teal-100 rounded-xl px-3 py-2.5 text-xs text-teal-700">
          {Number(consultFee) > 0
            ? "Patient will receive a payment link before confirmation."
            : "Token will be confirmed immediately (offline/free)."}
        </div>
        <div className="flex gap-3">
          <button onClick={onClose} className="zw-btn zw-btn-ghost flex-1">Cancel</button>
          <Button full loading={loading} onClick={approve} disabled={!queueId}>✓ Approve & Assign</Button>
        </div>
      </div>
    </Modal>
  );
}

// ── MODAL WRAPPER ─────────────────────────────────────────────────────────────
function Modal({ children, title, onClose }: { children: React.ReactNode; title: string; onClose: () => void }) {
  return (
    <>
      <div className="fixed inset-0 bg-black/40 backdrop-blur-sm z-50" onClick={onClose} />
      <div className="fixed inset-0 z-50 flex items-end sm:items-center justify-center p-4">
        <div className="bg-white w-full max-w-sm rounded-2xl shadow-2xl animate-slideUp">
          <div className="flex items-center justify-between px-5 py-4 border-b border-slate-100">
            <h3 className="font-bold text-slate-800">{title}</h3>
            <button onClick={onClose} className="w-8 h-8 flex items-center justify-center rounded-full hover:bg-slate-100 text-slate-400 transition-colors">✕</button>
          </div>
          <div className="p-5">{children}</div>
        </div>
      </div>
    </>
  );
}
