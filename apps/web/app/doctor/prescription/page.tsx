"use client";
import { useState } from "react";
import { useSearchParams, useRouter } from "next/navigation";
import { Button } from "@/components/ui/Button";
import { cn } from "@/lib/utils";
import api from "@/lib/api";
import { Suspense } from "react";

interface MedicineRow { name: string; dosage: string; frequency: string; duration: string; instructions: string; }

const FREQ_PRESETS = ["Once daily", "Twice daily", "Thrice daily", "Every 8 hours", "As needed", "Before meals", "After meals"];
const DUR_PRESETS = ["3 days", "5 days", "7 days", "10 days", "14 days", "1 month", "Ongoing"];

const emptyMed = (): MedicineRow => ({ name: "", dosage: "", frequency: "Twice daily", duration: "5 days", instructions: "" });

function PrescriptionForm() {
  const params = useSearchParams();
  const router = useRouter();
  const tokenId = params.get("tokenId");

  const [medicines, setMedicines] = useState<MedicineRow[]>([emptyMed()]);
  const [notes, setNotes] = useState("");
  const [followUp, setFollowUp] = useState("");
  const [loading, setLoading] = useState(false);
  const [saved, setSaved] = useState(false);

  function addMed() { setMedicines(prev => [...prev, emptyMed()]); }
  function removeMed(i: number) { setMedicines(prev => prev.filter((_, idx) => idx !== i)); }
  function updateMed(i: number, field: keyof MedicineRow, val: string) {
    setMedicines(prev => prev.map((m, idx) => idx === i ? { ...m, [field]: val } : m));
  }

  async function save() {
    setLoading(true);
    try {
      // POST /prescriptions
      await new Promise(r => setTimeout(r, 600));
      setSaved(true);
      setTimeout(() => router.push("/doctor/dashboard"), 2000);
    } finally { setLoading(false); }
  }

  return (
    <div className="min-h-screen bg-slate-50">
      <header className="zw-nav px-5 py-3.5 flex items-center gap-3">
        <button onClick={() => router.back()}
          className="w-8 h-8 flex items-center justify-center rounded-full hover:bg-slate-100 text-slate-400">
          <svg className="w-5 h-5" fill="none" stroke="currentColor" viewBox="0 0 24 24">
            <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M15 19l-7-7 7-7" />
          </svg>
        </button>
        <h1 className="font-bold text-slate-800">Write Prescription</h1>
      </header>

      <div className="max-w-2xl mx-auto px-4 py-5 pb-24 space-y-4">
        {saved && (
          <div className="bg-green-50 border border-green-200 rounded-xl px-4 py-3 flex items-center gap-2 animate-fadeIn">
            <span className="text-green-600 text-lg">✓</span>
            <p className="text-green-700 font-medium text-sm">Prescription saved! Redirecting…</p>
          </div>
        )}

        {/* Medicines */}
        <div className="zw-card p-5">
          <div className="flex items-center justify-between mb-4">
            <p className="font-semibold text-slate-800">Medicines</p>
            <button onClick={addMed} className="zw-btn zw-btn-ghost zw-btn-sm">+ Add</button>
          </div>

          <div className="space-y-5">
            {medicines.map((med, i) => (
              <div key={i} className="border border-slate-100 rounded-xl p-4 space-y-3 relative">
                {medicines.length > 1 && (
                  <button onClick={() => removeMed(i)}
                    className="absolute top-3 right-3 w-6 h-6 flex items-center justify-center rounded-full hover:bg-red-50 text-slate-300 hover:text-red-500 transition-colors text-sm">
                    ✕
                  </button>
                )}
                <div className="grid grid-cols-2 gap-3">
                  <div>
                    <label className="zw-label mb-1 block">Medicine name *</label>
                    <input value={med.name} onChange={e => updateMed(i, "name", e.target.value)}
                      className="zw-input" placeholder="e.g. Paracetamol" autoFocus={i === medicines.length - 1} />
                  </div>
                  <div>
                    <label className="zw-label mb-1 block">Dosage *</label>
                    <input value={med.dosage} onChange={e => updateMed(i, "dosage", e.target.value)}
                      className="zw-input" placeholder="e.g. 500mg" />
                  </div>
                </div>
                <div>
                  <label className="zw-label mb-1 block">Frequency</label>
                  <div className="flex flex-wrap gap-1.5 mb-2">
                    {FREQ_PRESETS.map(p => (
                      <button key={p} onClick={() => updateMed(i, "frequency", p)}
                        className={cn("text-xs px-2.5 py-1 rounded-full border transition-all",
                          med.frequency === p ? "bg-teal-600 text-white border-teal-600" : "border-slate-200 text-slate-500 hover:border-slate-300")}>
                        {p}
                      </button>
                    ))}
                  </div>
                  <input value={med.frequency} onChange={e => updateMed(i, "frequency", e.target.value)}
                    className="zw-input text-sm" placeholder="Custom frequency…" />
                </div>
                <div>
                  <label className="zw-label mb-1 block">Duration</label>
                  <div className="flex flex-wrap gap-1.5 mb-2">
                    {DUR_PRESETS.map(p => (
                      <button key={p} onClick={() => updateMed(i, "duration", p)}
                        className={cn("text-xs px-2.5 py-1 rounded-full border transition-all",
                          med.duration === p ? "bg-teal-600 text-white border-teal-600" : "border-slate-200 text-slate-500 hover:border-slate-300")}>
                        {p}
                      </button>
                    ))}
                  </div>
                </div>
                <div>
                  <label className="zw-label mb-1 block">Instructions</label>
                  <input value={med.instructions} onChange={e => updateMed(i, "instructions", e.target.value)}
                    className="zw-input text-sm" placeholder="e.g. After meals, with warm water" />
                </div>
              </div>
            ))}
          </div>
        </div>

        {/* Notes */}
        <div className="zw-card p-5">
          <label className="zw-label mb-2 block">Doctor's notes</label>
          <textarea value={notes} onChange={e => setNotes(e.target.value)} rows={3}
            className="zw-input resize-none" placeholder="Optional notes or advice for the patient…" />
        </div>

        {/* Follow-up */}
        <div className="zw-card p-5 flex items-center gap-4">
          <div className="flex-1">
            <label className="zw-label mb-1 block">Follow-up date</label>
            <input type="date" value={followUp} onChange={e => setFollowUp(e.target.value)}
              className="zw-input" />
          </div>
        </div>

        <Button full size="lg" onClick={save} loading={loading}
          disabled={medicines.some(m => !m.name || !m.dosage)}>
          💾 Save Prescription
        </Button>
      </div>
    </div>
  );
}

export default function PrescriptionPage() {
  return <Suspense><PrescriptionForm /></Suspense>;
}
