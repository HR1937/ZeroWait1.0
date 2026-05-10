"use client";
import { useState, useEffect } from "react";
import api from "@/lib/api";
import { Button } from "@/components/ui/Button";
import HospitalList from "@/components/admin/HospitalList";
import HospitalDetailPanel from "@/components/admin/HospitalDetailPanel";
import type { HospitalSummary } from "@/components/admin/types";

// ── CREATE HOSPITAL MODAL ───────────────────────────────────────────────────
function CreateHospitalModal({ onClose, onSuccess }: { onClose: () => void; onSuccess: (h: HospitalSummary) => void }) {
  const [form, setForm] = useState({
    name: "", registrationNumber: "", addressLine1: "",
    city: "", state: "", pincode: "", phone: "", email: "",
  });
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState("");

  const f = (field: keyof typeof form) => ({
    value: form[field],
    onChange: (e: React.ChangeEvent<HTMLInputElement>) => setForm(prev => ({ ...prev, [field]: e.target.value })),
    className: "zw-input" as const,
    required: true as const,
  });

  async function create(e: React.FormEvent) {
    e.preventDefault(); setLoading(true); setError("");
    try {
      const { data } = await api.post("/admin/hospitals", form);
      onSuccess(data.data);
    } catch (err: unknown) {
      setError((err as { response?: { data?: { error?: string } } }).response?.data?.error ?? "Failed to create hospital");
    } finally { setLoading(false); }
  }

  return (
    <>
      <div className="fixed inset-0 bg-black/50 backdrop-blur-sm z-50" onClick={onClose} />
      <div className="fixed inset-0 z-50 flex items-center justify-center p-4">
        <div className="bg-white w-full max-w-lg rounded-2xl shadow-2xl animate-slideUp max-h-[90vh] overflow-y-auto">
          <div className="sticky top-0 bg-white flex items-center justify-between px-5 py-4 border-b border-slate-100">
            <div>
              <h3 className="font-bold text-slate-800">Onboard Hospital</h3>
              <p className="text-xs text-slate-400 mt-0.5">Add a new hospital to the platform</p>
            </div>
            <button onClick={onClose} className="w-8 h-8 flex items-center justify-center rounded-full hover:bg-slate-100 text-slate-400 transition-colors">✕</button>
          </div>
          <form onSubmit={create} className="p-5 space-y-4">
            {error && (
              <div className="bg-red-50 border border-red-200 rounded-xl px-4 py-3 text-sm text-red-600">{error}</div>
            )}
            <div className="grid grid-cols-2 gap-3">
              <div className="col-span-2">
                <label className="zw-label mb-1.5 block">Hospital name *</label>
                <input {...f("name")} placeholder="e.g. City Care Hospital" />
              </div>
              <div>
                <label className="zw-label mb-1.5 block">Registration No. *</label>
                <input {...f("registrationNumber")} placeholder="e.g. MH-HOS-2024" />
              </div>
              <div>
                <label className="zw-label mb-1.5 block">Phone *</label>
                <input {...f("phone")} placeholder="+91 98765 43210" inputMode="numeric" />
              </div>
              <div className="col-span-2">
                <label className="zw-label mb-1.5 block">Address *</label>
                <input {...f("addressLine1")} placeholder="Street address" />
              </div>
              <div>
                <label className="zw-label mb-1.5 block">City *</label>
                <input {...f("city")} placeholder="Ahmedabad" />
              </div>
              <div>
                <label className="zw-label mb-1.5 block">State *</label>
                <input {...f("state")} placeholder="Gujarat" />
              </div>
              <div>
                <label className="zw-label mb-1.5 block">Pincode *</label>
                <input {...f("pincode")} placeholder="380001" maxLength={6} inputMode="numeric" />
              </div>
              <div>
                <label className="zw-label mb-1.5 block">Email *</label>
                <input {...f("email")} type="email" placeholder="info@hospital.com" />
              </div>
            </div>
            <div className="flex gap-3 pt-2">
              <button type="button" onClick={onClose} className="zw-btn zw-btn-ghost flex-1">Cancel</button>
              <Button type="submit" full loading={loading}>Onboard Hospital</Button>
            </div>
          </form>
        </div>
      </div>
    </>
  );
}

// ── ADMIN PAGE ──────────────────────────────────────────────────────────────
export default function AdminPage() {
  const [hospitals, setHospitals] = useState<HospitalSummary[]>([]);
  const [loading, setLoading] = useState(true);
  const [selectedId, setSelectedId] = useState<string | null>(null);
  const [showCreate, setShowCreate] = useState(false);

  useEffect(() => { loadHospitals(); }, []);

  async function loadHospitals() {
    try {
      const { data } = await api.get("/admin/hospitals");
      const list: HospitalSummary[] = data.data ?? [];
      setHospitals(list);
      // Auto-select first hospital
      if (list.length > 0 && !selectedId) setSelectedId(list[0].id);
    } catch {
      // noop
    } finally {
      setLoading(false);
    }
  }

  function handleHospitalCreated(h: HospitalSummary) {
    setHospitals(prev => [h, ...prev]);
    setSelectedId(h.id);
    setShowCreate(false);
  }

  function handleVerify(id: string) {
    setHospitals(prev => prev.map(h => h.id === id ? { ...h, isVerified: true } : h));
  }

  return (
    <div className="h-screen bg-slate-50 flex flex-col overflow-hidden">
      {/* Top nav */}
      <header className="zw-nav px-6 py-4 flex items-center gap-4 flex-shrink-0 z-30 border-b border-slate-200 shadow-sm bg-slate-900 text-white">
        <div className="w-8 h-8 bg-teal-500 rounded-lg flex items-center justify-center text-white font-black text-sm shadow-sm">ZW</div>
        <div>
          <span className="font-bold text-white text-base tracking-tight">ZeroWait</span>
          <span className="text-slate-400 text-sm ml-2 font-medium">Operational Control Center</span>
        </div>
        <div className="ml-auto flex items-center gap-3">
          <div className="flex items-center gap-2 text-xs font-semibold text-teal-400 bg-teal-900/50 px-3 py-1.5 rounded-full">
            <span className="w-1.5 h-1.5 bg-teal-400 rounded-full animate-pulse" />
            System Live
          </div>
          <span className="zw-badge bg-slate-800 text-slate-300 border border-slate-700 text-[10px] tracking-widest">ADMIN</span>
        </div>
      </header>

      {/* Two-panel body */}
      <div className="flex-1 flex overflow-hidden">
        {/* Left: hospital list */}
        <HospitalList
          hospitals={hospitals}
          selectedId={selectedId}
          onSelect={setSelectedId}
          onAddHospital={() => setShowCreate(true)}
          loading={loading}
        />

        {/* Right: detail panel or empty state */}
        {selectedId ? (
          <HospitalDetailPanel
            key={selectedId}
            hospitalId={selectedId}
            onVerify={handleVerify}
          />
        ) : (
          <div className="flex-1 flex items-center justify-center">
            <div className="text-center max-w-xs">
              <div className="w-16 h-16 bg-slate-100 rounded-2xl flex items-center justify-center text-3xl mx-auto mb-4">🏥</div>
              <p className="font-semibold text-slate-600 mb-1">Select a hospital</p>
              <p className="text-sm text-slate-400 mb-4">Choose a hospital from the list to manage departments, staff, and features</p>
              <button onClick={() => setShowCreate(true)} className="zw-btn zw-btn-primary zw-btn-sm">
                + Onboard New Hospital
              </button>
            </div>
          </div>
        )}
      </div>

      {/* Create hospital modal */}
      {showCreate && (
        <CreateHospitalModal
          onClose={() => setShowCreate(false)}
          onSuccess={handleHospitalCreated}
        />
      )}
    </div>
  );
}
