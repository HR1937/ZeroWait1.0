"use client";
import { useState, useEffect } from "react";
import api from "@/lib/api";
import { Skeleton } from "@/components/ui/Skeleton";
import { cn, formatDate } from "@/lib/utils";
import DepartmentTab from "./DepartmentTab";
import DoctorTab from "./DoctorTab";
import ReceptionistTab from "./ReceptionistTab";
import FeatureToggleTab from "./FeatureToggleTab";
import AuditTimeline from "./AuditTimeline";
import type { HospitalDetail, FeatureToggle } from "./types";

type Tab = "departments" | "doctors" | "receptionists" | "features" | "audit";

const TABS: { id: Tab; label: string; icon: string }[] = [
  { id: "departments",   label: "Departments",   icon: "🏢" },
  { id: "doctors",       label: "Doctors",        icon: "👨‍⚕️" },
  { id: "receptionists", label: "Receptionists",  icon: "🧑‍💼" },
  { id: "features",      label: "Features",       icon: "⚙️" },
  { id: "audit",         label: "Audit",          icon: "📋" },
];

interface Props {
  hospitalId: string;
  onVerify: (id: string) => void;
}

export default function HospitalDetailPanel({ hospitalId, onVerify }: Props) {
  const [hospital, setHospital] = useState<HospitalDetail | null>(null);
  const [tab, setTab] = useState<Tab>("departments");
  const [loading, setLoading] = useState(true);
  const [verifying, setVerifying] = useState(false);

  useEffect(() => {
    setLoading(true);
    setHospital(null);
    load();
  }, [hospitalId]);

  async function load() {
    try {
      const { data } = await api.get(`/admin/hospitals/${hospitalId}`);
      setHospital(data.data);
    } catch {
      // noop — show error state
    } finally {
      setLoading(false);
    }
  }

  async function verify() {
    if (!hospital || hospital.isVerified) return;
    setVerifying(true);
    try {
      await api.patch(`/admin/hospitals/${hospital.id}/verify`);
      setHospital(prev => prev ? { ...prev, isVerified: true } : prev);
      onVerify(hospital.id);
    } finally {
      setVerifying(false);
    }
  }

  function updateFeatures(updated: FeatureToggle) {
    setHospital(prev => prev ? { ...prev, featureToggle: updated } : prev);
  }

  if (loading) {
    return (
      <div className="flex-1 flex flex-col p-6 space-y-4">
        <Skeleton className="h-28 rounded-2xl" />
        <div className="flex gap-1">
          {TABS.map(t => <Skeleton key={t.id} className="h-9 w-28 rounded-xl" />)}
        </div>
        <Skeleton className="h-48 rounded-2xl" />
        <Skeleton className="h-32 rounded-2xl" />
      </div>
    );
  }

  if (!hospital) {
    return (
      <div className="flex-1 flex items-center justify-center">
        <div className="text-center">
          <div className="text-4xl mb-3">⚠️</div>
          <p className="font-semibold text-slate-600">Failed to load hospital</p>
          <button onClick={load} className="zw-btn zw-btn-ghost zw-btn-sm mt-3">Retry</button>
        </div>
      </div>
    );
  }

  const deptCount = hospital.departments.length;
  const doctorCount = hospital.departments.reduce((n, d) => n + d.doctors.length, 0);
  const receptionistCount = hospital.users.filter(u => u.role === "RECEPTIONIST").length;

  return (
    <div className="flex-1 flex flex-col min-h-0 overflow-hidden">
      {/* Hospital header */}
      <div className="px-6 py-5 border-b border-slate-200 bg-white flex-shrink-0 shadow-sm z-10 relative">
        <div className="flex items-start gap-5">
          <div className="w-14 h-14 bg-slate-900 rounded-xl flex items-center justify-center text-white text-2xl flex-shrink-0 shadow-sm border border-slate-700">
            🏥
          </div>
          <div className="flex-1 min-w-0">
            <div className="flex items-center gap-3 flex-wrap mb-1">
              <h2 className="font-extrabold text-slate-900 text-xl tracking-tight leading-tight">{hospital.name}</h2>
              {hospital.isVerified ? (
                <span className="zw-badge bg-teal-50 text-teal-700 border border-teal-200 text-[10px] uppercase tracking-wider">✓ Verified Node</span>
              ) : (
                <button
                  onClick={verify}
                  disabled={verifying}
                  className="zw-badge bg-amber-50 text-amber-700 border border-amber-200 hover:bg-amber-100 transition-colors cursor-pointer text-[10px] uppercase tracking-wider"
                >
                  {verifying ? "Authorizing…" : "⚠ Pending Authorization — Click to Verify"}
                </button>
              )}
            </div>
            <p className="text-sm font-medium text-slate-500 flex items-center gap-2">
              <span className="w-2 h-2 rounded-full bg-slate-300"></span>
              {hospital.addressLine1}, {hospital.city}, {hospital.state} – {hospital.pincode}
            </p>
            {/* Stats row */}
            <div className="flex items-center gap-6 mt-4 flex-wrap bg-slate-50 border border-slate-100 rounded-lg py-2 px-4 inline-flex">
              {[
                { label: "Departments Active", val: deptCount, icon: "🏢" },
                { label: "Doctors Synced", val: doctorCount, icon: "👨‍⚕️" },
                { label: "Receptionists Online", val: receptionistCount, icon: "🧑‍💼" },
              ].map(s => (
                <div key={s.label} className="flex items-center gap-2 border-r border-slate-200 pr-6 last:border-0 last:pr-0">
                  <span className="text-sm opacity-70">{s.icon}</span>
                  <div className="flex flex-col">
                    <span className="text-[10px] font-bold text-slate-400 uppercase tracking-wider leading-none">{s.label}</span>
                    <span className="text-base font-black text-slate-800 leading-tight">{s.val}</span>
                  </div>
                </div>
              ))}
              <div className="text-[11px] font-semibold uppercase tracking-wider text-slate-400 ml-auto flex flex-col items-end">
                <span>System Initialization</span>
                <span className="text-slate-600">{formatDate(hospital.createdAt)}</span>
              </div>
            </div>
          </div>
        </div>
      </div>

      {/* Tab bar */}
      <div className="px-6 py-3 border-b border-slate-100 flex-shrink-0">
        <div className="flex gap-1 overflow-x-auto">
          {TABS.map(t => (
            <button
              key={t.id}
              onClick={() => setTab(t.id)}
              className={cn(
                "flex items-center gap-1.5 px-3.5 py-2 rounded-xl text-sm font-semibold transition-all whitespace-nowrap",
                tab === t.id
                  ? "bg-slate-800 text-white"
                  : "text-slate-500 hover:bg-slate-100 hover:text-slate-700"
              )}
            >
              <span>{t.icon}</span>
              <span>{t.label}</span>
            </button>
          ))}
        </div>
      </div>

      {/* Tab content — scrollable */}
      <div className="flex-1 overflow-y-auto p-6">
        {tab === "departments" && (
          <DepartmentTab
            hospitalId={hospital.id}
            departments={hospital.departments}
            onRefresh={load}
          />
        )}
        {tab === "doctors" && (
          <DoctorTab
            hospitalId={hospital.id}
            departments={hospital.departments}
            onRefresh={load}
          />
        )}
        {tab === "receptionists" && (
          <ReceptionistTab
            hospitalId={hospital.id}
            departments={hospital.departments}
            staff={hospital.users}
            onRefresh={load}
          />
        )}
        {tab === "features" && hospital.featureToggle && (
          <FeatureToggleTab
            hospitalId={hospital.id}
            features={hospital.featureToggle}
            onUpdate={updateFeatures}
          />
        )}
        {tab === "audit" && (
          <AuditTimeline hospitalId={hospital.id} />
        )}
      </div>
    </div>
  );
}
