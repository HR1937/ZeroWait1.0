"use client";
import { cn } from "@/lib/utils";
import type { HospitalSummary } from "./types";

interface Props {
  hospitals: HospitalSummary[];
  selectedId: string | null;
  onSelect: (id: string) => void;
  onAddHospital: () => void;
  loading: boolean;
}

const DAY_ABBR = ["Su","Mo","Tu","We","Th","Fr","Sa"];

function onboardingScore(h: HospitalSummary): number {
  let score = 0;
  if (h.isVerified) score++;
  if (h._count.departments > 0) score++;
  if (h._count.users > 0) score++;
  if (h.featureToggle) score++;
  return score; // 0-4
}

function OnboardingRing({ score }: { score: number }) {
  const pct = (score / 4) * 100;
  const r = 10;
  const circ = 2 * Math.PI * r;
  const offset = circ - (pct / 100) * circ;
  return (
    <svg width="28" height="28" viewBox="0 0 28 28" className="flex-shrink-0">
      <circle cx="14" cy="14" r={r} fill="none" stroke="#e2e8f0" strokeWidth="2.5" />
      <circle cx="14" cy="14" r={r} fill="none"
        stroke={score === 4 ? "#0d9488" : score >= 2 ? "#f59e0b" : "#94a3b8"}
        strokeWidth="2.5"
        strokeDasharray={circ}
        strokeDashoffset={offset}
        strokeLinecap="round"
        transform="rotate(-90 14 14)"
        style={{ transition: "stroke-dashoffset .4s ease" }}
      />
      <text x="14" y="18" textAnchor="middle" fontSize="8" fontWeight="700"
        fill={score === 4 ? "#0d9488" : "#64748b"}>
        {score}/4
      </text>
    </svg>
  );
}

function HospitalSkeleton() {
  return (
    <div className="px-3 py-3.5 flex items-center gap-3">
      <div className="w-9 h-9 rounded-xl skeleton flex-shrink-0" />
      <div className="flex-1 space-y-1.5">
        <div className="h-3.5 w-28 rounded skeleton" />
        <div className="h-2.5 w-16 rounded skeleton" />
      </div>
    </div>
  );
}

export default function HospitalList({ hospitals, selectedId, onSelect, onAddHospital, loading }: Props) {
  return (
    <aside className="w-72 bg-white border-r border-slate-100 flex flex-col h-full flex-shrink-0">
      {/* Header */}
      <div className="px-4 py-4 border-b border-slate-100 flex-shrink-0">
        <div className="flex items-center justify-between mb-1">
          <p className="font-bold text-slate-800 text-sm">Hospitals</p>
          <button
            onClick={onAddHospital}
            className="w-7 h-7 rounded-lg bg-teal-600 text-white flex items-center justify-center hover:bg-teal-700 transition-colors text-lg leading-none"
            title="Add hospital"
          >
            +
          </button>
        </div>
        <p className="text-xs text-slate-400">{hospitals.length} onboarded</p>
      </div>

      {/* List */}
      <div className="flex-1 overflow-y-auto">
        {loading ? (
          Array.from({ length: 3 }).map((_, i) => <HospitalSkeleton key={i} />)
        ) : hospitals.length === 0 ? (
          <div className="py-12 px-5 text-center">
            <div className="text-3xl mb-2">🏥</div>
            <p className="text-sm font-semibold text-slate-600 mb-1">No hospitals</p>
            <p className="text-xs text-slate-400 mb-3">Add your first hospital to get started</p>
            <button onClick={onAddHospital} className="zw-btn zw-btn-primary zw-btn-sm">Add Hospital</button>
          </div>
        ) : (
          hospitals.map(h => {
            const score = onboardingScore(h);
            const isSelected = selectedId === h.id;
            return (
              <button
                key={h.id}
                onClick={() => onSelect(h.id)}
                className={cn(
                  "w-full text-left px-3 py-3.5 flex items-center gap-3 transition-all border-l-2 group",
                  isSelected
                    ? "bg-teal-50 border-l-teal-500"
                    : "border-l-transparent hover:bg-slate-50 hover:border-l-slate-200"
                )}
              >
                {/* Icon */}
                <div className={cn(
                  "w-9 h-9 rounded-xl flex items-center justify-center text-base flex-shrink-0 transition-colors",
                  isSelected ? "bg-teal-100" : "bg-slate-100 group-hover:bg-teal-50"
                )}>
                  🏥
                </div>

                {/* Info */}
                <div className="flex-1 min-w-0">
                  <div className="flex items-center gap-1.5 mb-0.5">
                    <p className={cn("text-sm font-semibold truncate", isSelected ? "text-teal-800" : "text-slate-800")}>
                      {h.name}
                    </p>
                    {h.isVerified && (
                      <span className="text-teal-500 text-xs flex-shrink-0">✓</span>
                    )}
                  </div>
                  <p className="text-xs text-slate-400 truncate">{h.city}, {h.state}</p>
                  <div className="flex items-center gap-2 mt-1">
                    <span className="text-[10px] text-slate-300">{h._count.departments} dept · {h._count.users} staff</span>
                  </div>
                </div>

                {/* Onboarding ring */}
                <OnboardingRing score={score} />
              </button>
            );
          })
        )}
      </div>

      {/* Footer hint */}
      <div className="px-4 py-3 border-t border-slate-100 flex-shrink-0">
        <p className="text-[10px] text-slate-300 leading-relaxed">
          Ring shows onboarding progress (verified · depts · staff · features)
        </p>
      </div>
    </aside>
  );
}
