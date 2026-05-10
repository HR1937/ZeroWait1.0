"use client";
import { useState, useEffect } from "react";
import { PatientNav } from "@/components/layout/PatientNav";
import { Skeleton, SkeletonList } from "@/components/ui/Skeleton";
import { Badge } from "@/components/ui/Badge";
import { formatDate, formatTime } from "@/lib/utils";
import { cn } from "@/lib/utils";
import api from "@/lib/api";
import Link from "next/link";

interface Medicine { name: string; dosage: string; frequency: string; duration: string; instructions?: string; }
interface Prescription { id: string; createdAt: string; followUpDate?: string; notes?: string; medicines: Medicine[]; doctor: { user: { name: string } }; }
interface Visit {
  id: string; createdAt: string; completedAt?: string;
  prescriptions: Prescription[];
  case?: { department: { name: string } };
}

export default function VisitsPage() {
  const [visits, setVisits] = useState<Visit[]>([]);
  const [selectedVisit, setSelectedVisit] = useState<Visit | null>(null);
  const [loading, setLoading] = useState(true);
  const [activeTab, setActiveTab] = useState<"visits" | "prescriptions">("visits");

  useEffect(() => { loadVisits(); }, []);

  async function loadVisits() {
    try {
      // GET /patient/visits — stubbed
      await new Promise(r => setTimeout(r, 800));
      setLoading(false);
    } catch { setLoading(false); }
  }

  const allPrescriptions = visits.flatMap(v => v.prescriptions);

  return (
    <div className="min-h-screen bg-slate-50">
      <PatientNav />
      <main className="pb-24 md:pb-8 md:ml-56">
        <div className="zw-container-md py-5">
          {/* Header */}
          <div className="mb-5">
            <h1 className="text-xl font-bold text-slate-800">Medical History</h1>
            <p className="text-sm text-slate-400 mt-0.5">Your visits and prescriptions</p>
          </div>

          {/* Tabs */}
          <div className="flex bg-white border border-slate-100 rounded-xl p-1 mb-5 gap-1">
            {([["visits", "📋 Visits"], ["prescriptions", "💊 Prescriptions"]] as const).map(([tab, label]) => (
              <button key={tab} onClick={() => setActiveTab(tab)}
                className={cn("flex-1 py-2.5 text-sm font-semibold rounded-lg transition-all",
                  activeTab === tab ? "bg-teal-600 text-white shadow-sm" : "text-slate-500 hover:text-slate-700")}>
                {label}
              </button>
            ))}
          </div>

          {loading ? (
            <SkeletonList count={4} />
          ) : activeTab === "visits" ? (
            <VisitList visits={visits} onSelect={setSelectedVisit} />
          ) : (
            <PrescriptionList prescriptions={allPrescriptions} />
          )}
        </div>
      </main>

      {/* Prescription detail drawer */}
      {selectedVisit && (
        <VisitDetailDrawer visit={selectedVisit} onClose={() => setSelectedVisit(null)} />
      )}
    </div>
  );
}

// ── VISIT LIST ─────────────────────────────────────────────────────────────────
function VisitList({ visits, onSelect }: { visits: Visit[]; onSelect: (v: Visit) => void }) {
  if (!visits.length) {
    return (
      <div className="zw-card p-10 text-center">
        <div className="text-4xl mb-3">📋</div>
        <h3 className="font-bold text-slate-600 mb-1">No visits yet</h3>
        <p className="text-slate-400 text-sm mb-4">Your consultation history will appear here</p>
        <Link href="/patient/book" className="zw-btn zw-btn-primary zw-btn-sm">
          Book your first appointment
        </Link>
      </div>
    );
  }

  return (
    <div className="space-y-3 stagger-children">
      {visits.map(v => (
        <button key={v.id} onClick={() => onSelect(v)}
          className="w-full zw-card p-4 text-left hover:border-teal-200 transition-all group zw-card-hover">
          <div className="flex items-start gap-4">
            <div className={cn(
              "w-12 h-12 rounded-xl flex items-center justify-center text-xl flex-shrink-0",
              v.completedAt ? "bg-teal-50" : "bg-amber-50"
            )}>
              {v.completedAt ? "✅" : "⏳"}
            </div>
            <div className="flex-1 min-w-0">
              <div className="flex items-center gap-2 mb-0.5">
                <p className="font-semibold text-slate-800 text-sm">
                  {v.case?.department.name ?? "General OPD"}
                </p>
                {v.completedAt && (
                  <span className="zw-badge zw-badge-teal text-[10px]">Completed</span>
                )}
              </div>
              <p className="text-xs text-slate-400">{formatDate(v.createdAt)}</p>
              {v.prescriptions.length > 0 && (
                <div className="mt-2 flex items-center gap-1.5 text-xs text-teal-600">
                  <span>💊</span>
                  <span>{v.prescriptions.length} prescription(s)</span>
                </div>
              )}
            </div>
            <svg className="w-4 h-4 text-slate-300 group-hover:text-teal-500 transition-colors mt-1" fill="none" stroke="currentColor" viewBox="0 0 24 24">
              <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M9 5l7 7-7 7" />
            </svg>
          </div>
        </button>
      ))}
    </div>
  );
}

// ── PRESCRIPTION LIST ─────────────────────────────────────────────────────────
function PrescriptionList({ prescriptions }: { prescriptions: Prescription[] }) {
  if (!prescriptions.length) {
    return (
      <div className="zw-card p-10 text-center">
        <div className="text-4xl mb-3">💊</div>
        <h3 className="font-bold text-slate-600 mb-1">No prescriptions</h3>
        <p className="text-slate-400 text-sm">Your prescriptions will appear here after consultations</p>
      </div>
    );
  }

  return (
    <div className="space-y-4 stagger-children">
      {prescriptions.map(p => (
        <div key={p.id} className="zw-card overflow-hidden">
          <div className="px-5 py-4 border-b border-slate-50 flex items-center justify-between">
            <div>
              <p className="font-semibold text-slate-800 text-sm">{p.doctor.user.name}</p>
              <p className="text-xs text-slate-400 mt-0.5">{formatDate(p.createdAt)}</p>
            </div>
            <button
              onClick={() => window.open(`/api/prescriptions/${p.id}/pdf`, "_blank")}
              className="zw-btn zw-btn-ghost zw-btn-sm flex items-center gap-1.5">
              <svg className="w-3.5 h-3.5" fill="none" stroke="currentColor" viewBox="0 0 24 24">
                <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M12 10v6m0 0l-3-3m3 3l3-3m2 8H7a2 2 0 01-2-2V5a2 2 0 012-2h5.586a1 1 0 01.707.293l5.414 5.414a1 1 0 01.293.707V19a2 2 0 01-2 2z" />
              </svg>
              PDF
            </button>
          </div>

          <div className="p-4 space-y-3">
            {p.medicines.map((m, i) => (
              <div key={i} className="bg-slate-50 rounded-xl p-3.5">
                <div className="flex items-start justify-between gap-3">
                  <div className="flex-1">
                    <p className="font-semibold text-slate-800 text-sm">{m.name}</p>
                    <p className="text-xs text-slate-500 mt-0.5">{m.dosage} · {m.frequency} · {m.duration}</p>
                    {m.instructions && (
                      <p className="text-xs text-teal-600 mt-1">📝 {m.instructions}</p>
                    )}
                  </div>
                  <span className="text-xl">💊</span>
                </div>
              </div>
            ))}
          </div>

          {p.followUpDate && (
            <div className="px-5 py-3 border-t border-slate-50 bg-blue-50 flex items-center gap-2">
              <span className="text-sm">📅</span>
              <p className="text-xs text-blue-700 font-medium">Follow-up: {formatDate(p.followUpDate)}</p>
            </div>
          )}

          {p.notes && (
            <div className="px-5 py-3 border-t border-slate-50">
              <p className="text-xs text-slate-500 italic">"{p.notes}"</p>
            </div>
          )}
        </div>
      ))}
    </div>
  );
}

// ── VISIT DETAIL DRAWER ───────────────────────────────────────────────────────
function VisitDetailDrawer({ visit, onClose }: { visit: Visit; onClose: () => void }) {
  return (
    <>
      <div className="fixed inset-0 bg-black/30 backdrop-blur-sm z-50" onClick={onClose} />
      <div className="fixed bottom-0 left-0 right-0 z-50 bg-white rounded-t-3xl shadow-2xl max-h-[85vh] overflow-y-auto animate-slideUp safe-bottom md:max-w-lg md:mx-auto md:left-0 md:right-0">
        <div className="sticky top-0 bg-white px-5 py-4 border-b border-slate-100 flex items-center justify-between rounded-t-3xl">
          <h3 className="font-bold text-slate-800">Visit Details</h3>
          <button onClick={onClose} className="w-8 h-8 flex items-center justify-center rounded-full hover:bg-slate-100 text-slate-500 transition-colors">✕</button>
        </div>
        <div className="p-5 space-y-4">
          <div className="grid grid-cols-2 gap-3">
            <div className="bg-slate-50 rounded-xl p-3">
              <p className="text-[10px] text-slate-400 uppercase tracking-wide mb-1">Date</p>
              <p className="text-sm font-semibold text-slate-700">{formatDate(visit.createdAt)}</p>
            </div>
            <div className="bg-slate-50 rounded-xl p-3">
              <p className="text-[10px] text-slate-400 uppercase tracking-wide mb-1">Department</p>
              <p className="text-sm font-semibold text-slate-700">{visit.case?.department.name ?? "General OPD"}</p>
            </div>
          </div>
          {visit.prescriptions.length > 0 ? (
            <PrescriptionList prescriptions={visit.prescriptions} />
          ) : (
            <div className="text-center py-6 text-slate-400 text-sm">No prescriptions for this visit</div>
          )}
        </div>
      </div>
    </>
  );
}
