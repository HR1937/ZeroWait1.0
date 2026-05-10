"use client";
import { useState, useCallback, useRef } from "react";
import { useRouter } from "next/navigation";
import { PatientNav } from "@/components/layout/PatientNav";
import { Button } from "@/components/ui/Button";
import { cn, formatTime } from "@/lib/utils";
import api from "@/lib/api";

// ── TYPES ──────────────────────────────────────────────────────────────────────
interface Hospital { id: string; name: string; city: string; distance?: number; departments: Department[]; }
interface Department { id: string; name: string; }
interface Doctor { id: string; user: { name: string }; specialization: string; departmentId: string; defaultAvgConsultMins: number; }
interface BookingDraft {
  hospital?: Hospital;
  department?: Department;
  doctor?: Doctor;
  symptoms: string;
  urgency: "routine" | "urgent" | "emergency";
}

const STEPS = ["Hospital", "Symptoms", "Doctor", "Review", "Pay"];

// ── MAIN COMPONENT ─────────────────────────────────────────────────────────────
export default function BookTokenPage() {
  const router = useRouter();
  const [step, setStep] = useState(0);
  const [draft, setDraft] = useState<BookingDraft>({ symptoms: "", urgency: "routine" });
  const [submitting, setSubmitting] = useState(false);

  const updateDraft = useCallback((partial: Partial<BookingDraft>) =>
    setDraft(prev => ({ ...prev, ...partial })), []);

  const canAdvance = [
    !!draft.hospital,
    draft.symptoms.trim().length >= 5,
    !!draft.doctor || !!draft.department,
    true,
    true,
  ][step] ?? true;

  async function handleBooking() {
    setSubmitting(true);
    try {
      // Find today's queue for the selected doctor
      const { data: queues } = await api.get("/queues/today");
      const queue = queues.data?.find((q: { doctorId: string }) => q.doctorId === draft.doctor?.id);
      if (!queue) throw new Error("No queue available for today");

      // Issue token
      const { data } = await api.post("/tokens", {
        queueId: queue.id,
        tokenType: "VIRTUAL",
        purpose: draft.symptoms,
        preferredDoctorId: draft.doctor?.id,
      });

      // Redirect to confirmation with token info
      router.push(`/patient/confirm?tokenId=${data.data.id}`);
    } catch (err) {
      console.error(err);
      setSubmitting(false);
    }
  }

  return (
    <div className="min-h-screen bg-slate-50">
      <PatientNav />
      <main className="pb-24 md:pb-8 md:ml-56 pt-4">
        <div className="zw-container-sm py-4">
          {/* Header */}
          <div className="mb-6">
            <button onClick={() => step > 0 ? setStep(s => s - 1) : router.back()}
              className="flex items-center gap-1.5 text-slate-400 hover:text-slate-600 text-sm mb-4 transition-colors">
              <svg className="w-4 h-4" fill="none" stroke="currentColor" viewBox="0 0 24 24">
                <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M15 19l-7-7 7-7" />
              </svg>
              {step > 0 ? "Back" : "Dashboard"}
            </button>
            <h1 className="text-2xl font-bold text-slate-800 mb-1">Book a token</h1>
            <p className="text-slate-500 text-sm">Takes less than 2 minutes</p>
          </div>

          {/* Step Indicator */}
          <StepBar steps={STEPS} current={step} />

          {/* Step Panels */}
          <div className="mt-6 animate-fadeIn" key={step}>
            {step === 0 && <StepHospital draft={draft} onSelect={(h) => { updateDraft({ hospital: h }); setStep(1); }} />}
            {step === 1 && <StepSymptoms draft={draft} onChange={updateDraft} />}
            {step === 2 && <StepDoctor draft={draft} onSelect={(d, dept) => { updateDraft({ doctor: d, department: dept }); setStep(3); }} />}
            {step === 3 && <StepReview draft={draft} />}
            {step === 4 && <StepPayment draft={draft} onPay={handleBooking} loading={submitting} />}
          </div>

          {/* Navigation buttons (except hospital + doctor steps which auto-advance) */}
          {step !== 0 && step !== 2 && (
            <div className="mt-6 flex gap-3">
              {step < 4 && (
                <Button variant="primary" full
                  disabled={!canAdvance}
                  onClick={() => setStep(s => s + 1)}>
                  {step === 3 ? "Proceed to Payment →" : "Continue →"}
                </Button>
              )}
            </div>
          )}
        </div>
      </main>
    </div>
  );
}

// ── STEP BAR ───────────────────────────────────────────────────────────────────
function StepBar({ steps, current }: { steps: string[]; current: number }) {
  return (
    <div className="flex items-center">
      {steps.map((label, i) => (
        <div key={label} className={cn("flex items-center", i < steps.length - 1 && "flex-1")}>
          <div className="flex flex-col items-center gap-1">
            <div className={cn(
              "w-8 h-8 rounded-full flex items-center justify-center text-sm font-bold transition-all",
              i < current  && "bg-teal-600 text-white",
              i === current && "bg-teal-600 text-white ring-4 ring-teal-100",
              i > current  && "bg-slate-100 text-slate-400"
            )}>
              {i < current ? "✓" : i + 1}
            </div>
            <span className={cn("text-[10px] font-medium hidden sm:block",
              i <= current ? "text-teal-700" : "text-slate-400")}>
              {label}
            </span>
          </div>
          {i < steps.length - 1 && (
            <div className={cn("h-0.5 flex-1 mx-2 mb-4 transition-colors", i < current ? "bg-teal-500" : "bg-slate-200")} />
          )}
        </div>
      ))}
    </div>
  );
}

// ── STEP 0: HOSPITAL ──────────────────────────────────────────────────────────
function StepHospital({ draft, onSelect }: { draft: BookingDraft; onSelect: (h: Hospital) => void }) {
  const [query, setQuery] = useState("");
  const [results, setResults] = useState<Hospital[]>([]);
  const [loading, setLoading] = useState(false);
  const [used, setUsed] = useState(false);

  async function search(q: string) {
    setQuery(q);
    if (q.length < 2) return;
    setLoading(true);
    try {
      // Stubbed — would call /hospitals?search=q
      await new Promise(r => setTimeout(r, 300));
      setResults([
        { id: "h1", name: "City Care Hospital", city: "Ahmedabad", distance: 1.2, departments: [{ id: "d1", name: "General OPD" }, { id: "d2", name: "Cardiology" }] },
        { id: "h2", name: "Sunrise Medical Centre", city: "Ahmedabad", distance: 2.8, departments: [{ id: "d3", name: "Orthopaedics" }] },
      ].filter(h => h.name.toLowerCase().includes(q.toLowerCase())));
    } finally { setLoading(false); }
  }

  return (
    <div className="space-y-4">
      <div className="zw-card p-5">
        <p className="zw-label mb-3">Search hospital or clinic</p>
        <div className="relative">
          <input
            className="zw-input pr-10" placeholder="Type hospital name or city…"
            value={query} onChange={e => search(e.target.value)}
            autoFocus
          />
          {loading && (
            <div className="absolute right-3 top-3.5">
              <span className="flex gap-1">
                {[0,1,2].map(i => (
                  <span key={i} className="loading-dot text-teal-400" style={{ animationDelay: `${i * 0.2}s` }} />
                ))}
              </span>
            </div>
          )}
        </div>
      </div>

      {/* Results */}
      {results.length > 0 && (
        <div className="zw-card overflow-hidden">
          {results.map((h, i) => (
            <button key={h.id} onClick={() => onSelect(h)}
              className={cn(
                "w-full flex items-center gap-4 px-5 py-4 text-left hover:bg-teal-50 transition-colors",
                i > 0 && "border-t border-slate-50"
              )}>
              <div className="w-11 h-11 bg-teal-100 rounded-xl flex items-center justify-center text-xl flex-shrink-0">🏥</div>
              <div className="flex-1 min-w-0">
                <p className="font-semibold text-slate-800 text-sm">{h.name}</p>
                <p className="text-xs text-slate-400 mt-0.5">{h.city}</p>
                <div className="flex gap-2 mt-1 flex-wrap">
                  {h.departments.slice(0, 3).map(d => (
                    <span key={d.id} className="text-[10px] bg-teal-50 text-teal-600 px-2 py-0.5 rounded-full">{d.name}</span>
                  ))}
                </div>
              </div>
              {h.distance && (
                <span className="text-xs text-slate-400 flex-shrink-0">📍 {h.distance}km</span>
              )}
            </button>
          ))}
        </div>
      )}

      {/* Empty state */}
      {query.length > 2 && results.length === 0 && !loading && (
        <div className="zw-card p-8 text-center">
          <div className="text-3xl mb-2">🔍</div>
          <p className="text-slate-600 font-medium">No hospitals found</p>
          <p className="text-slate-400 text-sm mt-1">Try a different name or city</p>
        </div>
      )}

      {/* Initial empty state */}
      {!query && (
        <div className="text-center py-8">
          <div className="text-4xl mb-3">📍</div>
          <p className="text-slate-500 text-sm">Start typing to search hospitals near you</p>
        </div>
      )}
    </div>
  );
}

// ── STEP 1: SYMPTOMS ──────────────────────────────────────────────────────────
function StepSymptoms({ draft, onChange }: { draft: BookingDraft; onChange: (d: Partial<BookingDraft>) => void }) {
  const listening = useRef(false);
  const [recording, setRecording] = useState(false);

  function startVoice() {
    if (typeof window === "undefined") return;
    // eslint-disable-next-line @typescript-eslint/no-explicit-any
    const SpeechRec = (window as any).SpeechRecognition ?? (window as any).webkitSpeechRecognition;
    if (!SpeechRec) return;
    const rec = new SpeechRec();
    rec.lang = "en-IN";
    rec.interimResults = false;
    rec.onstart = () => setRecording(true);
    rec.onend   = () => setRecording(false);
    // eslint-disable-next-line @typescript-eslint/no-explicit-any
    rec.onresult = (e: any) => {
      const text = e.results[0][0].transcript;
      onChange({ symptoms: draft.symptoms ? `${draft.symptoms} ${text}` : text });
    };
    rec.start();
  }

  const urgencyOptions = [
    { value: "routine",   label: "Routine",   icon: "🟡", desc: "No urgency, regular checkup" },
    { value: "urgent",    label: "Urgent",    icon: "🟠", desc: "Needs attention today" },
    { value: "emergency", label: "Emergency", icon: "🔴", desc: "Needs immediate care" },
  ] as const;

  return (
    <div className="space-y-5">
      <div className="zw-card p-5">
        <div className="flex items-center justify-between mb-3">
          <p className="zw-label">Describe your symptoms</p>
          <button onClick={startVoice}
            className={cn("flex items-center gap-1.5 text-xs font-medium px-3 py-1.5 rounded-full transition-all",
              recording ? "bg-red-100 text-red-600 animate-pulse-soft" : "bg-teal-50 text-teal-600 hover:bg-teal-100")}>
            {recording ? "🎙️ Listening…" : "🎙️ Speak"}
          </button>
        </div>
        <textarea
          className="zw-input resize-none"
          rows={4}
          placeholder="e.g. I have had a headache for 3 days, fever at night, and throat pain…"
          value={draft.symptoms}
          onChange={e => onChange({ symptoms: e.target.value })}
          autoFocus
        />
        <div className="flex justify-between mt-2">
          <span className="text-xs text-slate-400">Be as specific as possible — it helps the doctor prepare</span>
          <span className={cn("text-xs", draft.symptoms.length < 5 ? "text-slate-300" : "text-teal-500")}>
            {draft.symptoms.length} chars
          </span>
        </div>
      </div>

      <div className="zw-card p-5">
        <p className="zw-label mb-3">Urgency level</p>
        <div className="grid grid-cols-3 gap-3">
          {urgencyOptions.map(opt => (
            <button key={opt.value}
              onClick={() => onChange({ urgency: opt.value })}
              className={cn(
                "flex flex-col items-center gap-1.5 p-3 rounded-xl border-2 text-center transition-all",
                draft.urgency === opt.value
                  ? "border-teal-500 bg-teal-50"
                  : "border-slate-100 hover:border-slate-200 bg-white"
              )}>
              <span className="text-2xl">{opt.icon}</span>
              <span className="text-xs font-semibold text-slate-700">{opt.label}</span>
              <span className="text-[10px] text-slate-400 leading-tight">{opt.desc}</span>
            </button>
          ))}
        </div>
      </div>
    </div>
  );
}

// ── STEP 2: DOCTOR SELECTION ──────────────────────────────────────────────────
function StepDoctor({ draft, onSelect }: { draft: BookingDraft; onSelect: (d: Doctor | undefined, dept: Department) => void }) {
  const [loading, setLoading] = useState(false);

  const doctors: Doctor[] = [
    { id: "doc1", user: { name: "Dr. Priya Shah" }, specialization: "General Medicine", departmentId: "d1", defaultAvgConsultMins: 10 },
    { id: "doc2", user: { name: "Dr. Rahul Mehta" }, specialization: "General Medicine", departmentId: "d1", defaultAvgConsultMins: 12 },
  ];

  return (
    <div className="space-y-4">
      <div className="zw-card p-5">
        <p className="zw-label mb-1">Hospital</p>
        <p className="font-semibold text-slate-700">{draft.hospital?.name}</p>
      </div>

      <p className="zw-label">Select doctor</p>
      <div className="space-y-3">
        {doctors.map(doc => {
          const dept = draft.hospital?.departments.find(d => d.id === doc.departmentId) ?? { id: doc.departmentId, name: "General OPD" };
          return (
            <button key={doc.id} onClick={() => onSelect(doc, dept)}
              className="w-full zw-card p-4 text-left hover:border-teal-200 transition-all group zw-card-hover">
              <div className="flex items-center gap-4">
                <div className="w-12 h-12 bg-gradient-to-br from-teal-400 to-teal-600 rounded-2xl flex items-center justify-center text-white font-bold text-lg flex-shrink-0">
                  {doc.user.name.split(" ").filter((_, i) => i > 0).map(w => w[0]).join("").slice(0, 2)}
                </div>
                <div className="flex-1">
                  <p className="font-semibold text-slate-800">{doc.user.name}</p>
                  <p className="text-sm text-slate-500">{doc.specialization} · {dept.name}</p>
                  <p className="text-xs text-teal-600 mt-1">~{doc.defaultAvgConsultMins} min/patient</p>
                </div>
                <svg className="w-5 h-5 text-slate-300 group-hover:text-teal-500 transition-colors" fill="none" stroke="currentColor" viewBox="0 0 24 24">
                  <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M9 5l7 7-7 7" />
                </svg>
              </div>
            </button>
          );
        })}
      </div>

      <button className="w-full text-sm text-teal-600 hover:underline py-2">
        No preference — assign me to any available doctor
      </button>
    </div>
  );
}

// ── STEP 3: REVIEW ────────────────────────────────────────────────────────────
function StepReview({ draft }: { draft: BookingDraft }) {
  const urgencyIcons = { routine: "🟡", urgent: "🟠", emergency: "🔴" };

  return (
    <div className="space-y-4">
      <div className="zw-card overflow-hidden">
        <div className="px-5 pt-5 pb-4 border-b border-slate-50">
          <p className="zw-label mb-1">Booking summary</p>
          <p className="text-xs text-slate-400">Please review before payment</p>
        </div>
        <div className="divide-y divide-slate-50">
          {[
            { label: "Hospital", value: draft.hospital?.name ?? "—" },
            { label: "Department", value: draft.department?.name ?? "—" },
            { label: "Doctor", value: draft.doctor?.user.name ?? "Any available" },
            { label: "Urgency", value: `${urgencyIcons[draft.urgency]} ${draft.urgency.charAt(0).toUpperCase() + draft.urgency.slice(1)}` },
            { label: "Symptoms", value: draft.symptoms },
          ].map(row => (
            <div key={row.label} className="flex gap-4 px-5 py-3.5">
              <span className="text-sm text-slate-400 w-24 flex-shrink-0">{row.label}</span>
              <span className="text-sm font-medium text-slate-700">{row.value}</span>
            </div>
          ))}
        </div>
      </div>

      <div className="zw-card p-5 border-2 border-teal-100">
        <div className="flex items-start gap-3">
          <div className="w-10 h-10 bg-teal-100 rounded-xl flex items-center justify-center text-lg flex-shrink-0">💳</div>
          <div>
            <p className="font-semibold text-slate-800">Commitment fee</p>
            <p className="text-sm text-slate-500 mt-0.5">₹25 is charged now to confirm your spot</p>
            <p className="text-xs text-teal-600 mt-1.5">This is adjusted against consultation fee</p>
          </div>
          <p className="text-2xl font-bold text-slate-800 ml-auto">₹25</p>
        </div>
      </div>

      <div className="bg-amber-50 border border-amber-100 rounded-xl px-4 py-3">
        <p className="text-xs text-amber-700">
          <strong>⏰ Important:</strong> After approval, you'll need to complete consultation payment within 3 hours to hold your token.
        </p>
      </div>
    </div>
  );
}

// ── STEP 4: PAYMENT ───────────────────────────────────────────────────────────
function StepPayment({ draft, onPay, loading }: { draft: BookingDraft; onPay: () => void; loading: boolean }) {
  return (
    <div className="space-y-4">
      <div className="zw-card p-6 text-center">
        <div className="w-16 h-16 bg-teal-100 rounded-2xl flex items-center justify-center text-3xl mx-auto mb-4">🔒</div>
        <h3 className="text-xl font-bold text-slate-800 mb-2">Secure payment</h3>
        <p className="text-slate-500 text-sm">Powered by Razorpay · 100% encrypted</p>
        <div className="mt-6 bg-teal-50 rounded-xl p-4 flex items-center justify-between">
          <span className="text-slate-600 font-medium">Commitment fee</span>
          <span className="text-2xl font-bold text-teal-600">₹25</span>
        </div>
      </div>

      <Button variant="primary" full size="lg" onClick={onPay} loading={loading}>
        {loading ? "Processing…" : "Pay ₹25 & Book Token"}
      </Button>

      <p className="text-center text-xs text-slate-400">
        By booking, you agree to ZeroWait's cancellation policy.<br />
        Full refund if cancelled more than 24 hours before.
      </p>
    </div>
  );
}
