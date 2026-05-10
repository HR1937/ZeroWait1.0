"use client";
import { useState } from "react";
import api from "@/lib/api";
import { Button } from "@/components/ui/Button";
import ScheduleBuilder from "./ScheduleBuilder";
import BreakManager from "./BreakManager";
import type { Department, Doctor, Schedule, DoctorBreak } from "./types";
import { cn } from "@/lib/utils";

const DAYS = ["Sun", "Mon", "Tue", "Wed", "Thu", "Fri", "Sat"];

interface Props {
  hospitalId: string;
  departments: Department[];
  onRefresh: () => void;
}

function DoctorCard({ doctor }: { doctor: Doctor }) {
  const [expanded, setExpanded] = useState(false);
  const days = new Set(doctor.schedules.map(s => s.dayOfWeek));

  return (
    <div className="zw-card overflow-hidden">
      <button
        type="button"
        onClick={() => setExpanded(e => !e)}
        className="w-full p-4 flex items-center gap-4 text-left hover:bg-slate-50 transition-colors"
      >
        <div className="w-10 h-10 bg-gradient-to-br from-teal-400 to-teal-600 rounded-xl flex items-center justify-center text-white font-bold text-sm flex-shrink-0">
          {doctor.user.name.charAt(0)}
        </div>
        <div className="flex-1 min-w-0">
          <p className="font-semibold text-slate-800 text-sm">{doctor.user.name}</p>
          <p className="text-xs text-slate-400 mt-0.5">{doctor.specialization} · {doctor.qualification}</p>
        </div>
        <div className="flex items-center gap-3 flex-shrink-0">
          <div className="flex gap-0.5">
            {[1,2,3,4,5,6,0].map(d => (
              <div key={d} className={cn("w-4 h-4 rounded text-[8px] font-bold flex items-center justify-center",
                days.has(d) ? "bg-teal-100 text-teal-700" : "bg-slate-100 text-slate-300")}>
                {DAYS[d][0]}
              </div>
            ))}
          </div>
          <span className="text-xs text-slate-400">{doctor.defaultAvgConsultMins}m avg</span>
          <span className={cn("text-xs transition-transform", expanded ? "rotate-180" : "")}>▾</span>
        </div>
      </button>

      {expanded && (
        <div className="px-4 pb-4 border-t border-slate-100 pt-3 animate-fadeIn">
          <div className="grid grid-cols-2 gap-4 text-xs text-slate-600">
            <div>
              <p className="font-bold text-slate-400 uppercase tracking-wide mb-2" style={{ fontSize: "10px" }}>Schedule</p>
              {doctor.schedules.length === 0 ? (
                <p className="text-slate-400 italic">No schedule set</p>
              ) : (
                <div className="space-y-1">
                  {[...doctor.schedules].sort((a,b) => a.dayOfWeek - b.dayOfWeek).map(s => (
                    <div key={s.dayOfWeek} className="flex gap-2">
                      <span className="font-semibold w-8">{DAYS[s.dayOfWeek]}</span>
                      <span className="text-slate-500">{s.startTime} – {s.endTime}</span>
                    </div>
                  ))}
                </div>
              )}
            </div>
            <div>
              <p className="font-bold text-slate-400 uppercase tracking-wide mb-2" style={{ fontSize: "10px" }}>Breaks</p>
              {doctor.breaks.length === 0 ? (
                <p className="text-slate-400 italic">No breaks configured</p>
              ) : (
                <div className="space-y-1">
                  {doctor.breaks.map((b, i) => (
                    <div key={i} className="flex gap-2">
                      <span className="font-semibold">{b.label}:</span>
                      <span className="text-slate-500">{b.startTime} – {b.endTime}</span>
                    </div>
                  ))}
                </div>
              )}
            </div>
          </div>
        </div>
      )}
    </div>
  );
}

interface AddDoctorFormProps {
  hospitalId: string;
  departments: Department[];
  onSuccess: () => void;
  onCancel: () => void;
}

function AddDoctorForm({ hospitalId, departments, onSuccess, onCancel }: AddDoctorFormProps) {
  const [form, setForm] = useState({
    name: "", email: "", password: "", phone: "",
    departmentId: departments[0]?.id ?? "",
    specialization: "", qualification: "",
    defaultAvgConsultMins: 10,
  });
  const [schedules, setSchedules] = useState<Schedule[]>([]);
  const [breaks, setBreaks] = useState<DoctorBreak[]>([]);
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState("");

  const f = (field: keyof typeof form) => ({
    value: String(form[field]),
    onChange: (e: React.ChangeEvent<HTMLInputElement | HTMLSelectElement>) =>
      setForm(prev => ({ ...prev, [field]: field === "defaultAvgConsultMins" ? Number(e.target.value) : e.target.value })),
    className: "zw-input" as const,
  });

  async function submit(e: React.FormEvent) {
    e.preventDefault();
    setLoading(true); setError("");
    try {
      await api.post(`/admin/hospitals/${hospitalId}/doctors`, {
        ...form,
        schedule: schedules.length > 0 ? schedules : undefined,
        breaks: breaks.length > 0 ? breaks : undefined,
      });
      onSuccess();
    } catch (err: unknown) {
      setError((err as { response?: { data?: { error?: string } } }).response?.data?.error ?? "Failed to add doctor");
    } finally {
      setLoading(false);
    }
  }

  return (
    <form onSubmit={submit} className="zw-card p-5 border-2 border-dashed border-teal-200 bg-teal-50/30 animate-fadeIn">
      <p className="font-semibold text-slate-800 mb-4">Add Doctor</p>
      {error && (
        <div className="bg-red-50 border border-red-200 rounded-xl px-3 py-2 mb-4 text-xs text-red-600">{error}</div>
      )}

      <div className="grid grid-cols-2 gap-3 mb-4">
        <div className="col-span-2">
          <label className="zw-label mb-1.5 block">Full name *</label>
          <input {...f("name")} required placeholder="Dr. First Last" />
        </div>
        <div>
          <label className="zw-label mb-1.5 block">Email *</label>
          <input {...f("email")} required type="email" placeholder="doctor@hospital.com" />
        </div>
        <div>
          <label className="zw-label mb-1.5 block">Password *</label>
          <input {...f("password")} required type="password" placeholder="Min 8 chars" minLength={8} />
        </div>
        <div>
          <label className="zw-label mb-1.5 block">Phone</label>
          <input {...f("phone")} placeholder="10-digit number" inputMode="numeric" />
        </div>
        <div>
          <label className="zw-label mb-1.5 block">Department *</label>
          <select
            value={form.departmentId}
            onChange={e => setForm(p => ({ ...p, departmentId: e.target.value }))}
            required
            className="zw-input"
          >
            <option value="">Select department…</option>
            {departments.map(d => (
              <option key={d.id} value={d.id}>{d.name}</option>
            ))}
          </select>
        </div>
        <div>
          <label className="zw-label mb-1.5 block">Specialization *</label>
          <input {...f("specialization")} required placeholder="e.g. Cardiologist" />
        </div>
        <div>
          <label className="zw-label mb-1.5 block">Qualification *</label>
          <input {...f("qualification")} required placeholder="e.g. MD, MBBS" />
        </div>
        <div>
          <label className="zw-label mb-1.5 block">Avg. consult (mins)</label>
          <input
            type="number"
            min={1}
            max={120}
            value={form.defaultAvgConsultMins}
            onChange={e => setForm(p => ({ ...p, defaultAvgConsultMins: Number(e.target.value) }))}
            className="zw-input"
          />
        </div>
      </div>

      {/* Schedule */}
      <div className="border-t border-slate-100 pt-4 mb-4">
        <ScheduleBuilder schedules={schedules} onChange={setSchedules} />
      </div>

      {/* Breaks */}
      <div className="border-t border-slate-100 pt-4 mb-4">
        <BreakManager breaks={breaks} onChange={setBreaks} />
      </div>

      <div className="flex gap-2 pt-1">
        <button type="button" onClick={onCancel} className="zw-btn zw-btn-ghost zw-btn-sm flex-1">Cancel</button>
        <Button type="submit" size="sm" loading={loading} className="flex-1">Add Doctor</Button>
      </div>
    </form>
  );
}

export default function DoctorTab({ hospitalId, departments, onRefresh }: Props) {
  const [showAdd, setShowAdd] = useState(false);
  const allDoctors = departments.flatMap(d => d.doctors.map(doc => ({ ...doc, deptName: d.name })));

  function handleSuccess() {
    setShowAdd(false);
    onRefresh();
  }

  return (
    <div className="space-y-4">
      <div className="flex items-center justify-between">
        <div>
          <p className="font-semibold text-slate-800">Doctors</p>
          <p className="text-xs text-slate-400 mt-0.5">{allDoctors.length} configured</p>
        </div>
        {!showAdd && (
          <button onClick={() => setShowAdd(true)} className="zw-btn zw-btn-primary zw-btn-sm">
            + Add Doctor
          </button>
        )}
      </div>

      {showAdd && (
        <AddDoctorForm
          hospitalId={hospitalId}
          departments={departments}
          onSuccess={handleSuccess}
          onCancel={() => setShowAdd(false)}
        />
      )}

      {allDoctors.length === 0 && !showAdd ? (
        <div className="zw-card p-8 text-center">
          <div className="text-4xl mb-3">👨‍⚕️</div>
          <p className="font-semibold text-slate-600 mb-1">No doctors yet</p>
          <p className="text-sm text-slate-400 mb-4">
            {departments.length === 0
              ? "Create at least one department first"
              : "Add doctors to start managing queues"}
          </p>
          {departments.length > 0 && (
            <button onClick={() => setShowAdd(true)} className="zw-btn zw-btn-primary zw-btn-sm">
              Add First Doctor
            </button>
          )}
        </div>
      ) : (
        <div className="space-y-2 stagger-children">
          {allDoctors.map(doc => (
            <DoctorCard key={doc.id} doctor={doc} />
          ))}
        </div>
      )}
    </div>
  );
}
