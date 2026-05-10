"use client";
import { useState } from "react";
import api from "@/lib/api";
import { Button } from "@/components/ui/Button";
import { cn } from "@/lib/utils";
import type { Department, StaffUser } from "./types";

interface Props {
  hospitalId: string;
  departments: Department[];
  staff: StaffUser[];
  onRefresh: () => void;
}

function ReceptionistCard({ user, departments }: { user: StaffUser; departments: Department[] }) {
  const deptIds = new Set(user.receptionist?.departments.map(d => d.departmentId) ?? []);
  const assignedDepts = departments.filter(d => deptIds.has(d.id));

  return (
    <div className="zw-card p-4 flex items-center gap-4">
      <div className="w-10 h-10 bg-gradient-to-br from-purple-400 to-purple-600 rounded-xl flex items-center justify-center text-white font-bold text-sm flex-shrink-0">
        {user.name.charAt(0)}
      </div>
      <div className="flex-1 min-w-0">
        <p className="font-semibold text-slate-800 text-sm">{user.name}</p>
        <p className="text-xs text-slate-400 mt-0.5">{user.auth?.email ?? "—"}</p>
        <div className="flex flex-wrap gap-1 mt-1.5">
          {assignedDepts.length > 0 ? assignedDepts.map(d => (
            <span key={d.id} className="zw-badge zw-badge-teal text-[10px]">{d.name}</span>
          )) : (
            <span className="text-xs text-slate-400 italic">No departments assigned</span>
          )}
        </div>
      </div>
    </div>
  );
}

interface AddFormProps {
  hospitalId: string;
  departments: Department[];
  onSuccess: () => void;
  onCancel: () => void;
}

function AddReceptionistForm({ hospitalId, departments, onSuccess, onCancel }: AddFormProps) {
  const [form, setForm] = useState({ name: "", email: "", password: "", phone: "" });
  const [deptIds, setDeptIds] = useState<string[]>([]);
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState("");

  const f = (field: keyof typeof form) => ({
    value: form[field],
    onChange: (e: React.ChangeEvent<HTMLInputElement>) =>
      setForm(prev => ({ ...prev, [field]: e.target.value })),
    className: "zw-input" as const,
  });

  function toggleDept(id: string) {
    setDeptIds(prev => prev.includes(id) ? prev.filter(x => x !== id) : [...prev, id]);
  }

  async function submit(e: React.FormEvent) {
    e.preventDefault();
    if (deptIds.length === 0) { setError("Select at least one department"); return; }
    setLoading(true); setError("");
    try {
      await api.post(`/admin/hospitals/${hospitalId}/receptionists`, {
        ...form,
        phone: form.phone || undefined,
        departmentIds: deptIds,
      });
      onSuccess();
    } catch (err: unknown) {
      setError((err as { response?: { data?: { error?: string } } }).response?.data?.error ?? "Failed to add receptionist");
    } finally {
      setLoading(false);
    }
  }

  return (
    <form onSubmit={submit} className="zw-card p-5 border-2 border-dashed border-purple-200 bg-purple-50/20 animate-fadeIn">
      <p className="font-semibold text-slate-800 mb-4">Add Receptionist</p>
      {error && (
        <div className="bg-red-50 border border-red-200 rounded-xl px-3 py-2 mb-4 text-xs text-red-600">{error}</div>
      )}
      <div className="grid grid-cols-2 gap-3 mb-4">
        <div className="col-span-2">
          <label className="zw-label mb-1.5 block">Full name *</label>
          <input {...f("name")} required placeholder="Full name" />
        </div>
        <div>
          <label className="zw-label mb-1.5 block">Email *</label>
          <input {...f("email")} required type="email" placeholder="email@hospital.com" />
        </div>
        <div>
          <label className="zw-label mb-1.5 block">Password *</label>
          <input {...f("password")} required type="password" placeholder="Min 8 chars" minLength={8} />
        </div>
        <div className="col-span-2">
          <label className="zw-label mb-1.5 block">Phone</label>
          <input {...f("phone")} placeholder="10-digit number" inputMode="numeric" />
        </div>
      </div>

      {/* Department multi-select */}
      <div className="mb-4">
        <label className="zw-label mb-2 block">Assigned departments *</label>
        {departments.length === 0 ? (
          <p className="text-xs text-slate-400 italic">No departments available — create departments first</p>
        ) : (
          <div className="flex flex-wrap gap-2">
            {departments.map(d => (
              <button
                key={d.id}
                type="button"
                onClick={() => toggleDept(d.id)}
                className={cn(
                  "px-3 py-1.5 rounded-lg text-xs font-semibold border transition-all",
                  deptIds.includes(d.id)
                    ? "bg-purple-600 text-white border-purple-600"
                    : "bg-white text-slate-500 border-slate-200 hover:border-purple-300 hover:text-purple-600"
                )}
              >
                {d.name}
              </button>
            ))}
          </div>
        )}
        {deptIds.length > 0 && (
          <p className="text-[10px] text-purple-600 mt-1.5">{deptIds.length} department{deptIds.length !== 1 ? "s" : ""} selected</p>
        )}
      </div>

      <div className="flex gap-2">
        <button type="button" onClick={onCancel} className="zw-btn zw-btn-ghost zw-btn-sm flex-1">Cancel</button>
        <Button type="submit" size="sm" loading={loading} className="flex-1">Add Receptionist</Button>
      </div>
    </form>
  );
}

export default function ReceptionistTab({ hospitalId, departments, staff, onRefresh }: Props) {
  const [showAdd, setShowAdd] = useState(false);
  const receptionists = staff.filter(u => u.role === "RECEPTIONIST");

  function handleSuccess() {
    setShowAdd(false);
    onRefresh();
  }

  return (
    <div className="space-y-4">
      <div className="flex items-center justify-between">
        <div>
          <p className="font-semibold text-slate-800">Receptionists</p>
          <p className="text-xs text-slate-400 mt-0.5">{receptionists.length} configured</p>
        </div>
        {!showAdd && (
          <button onClick={() => setShowAdd(true)} className="zw-btn zw-btn-primary zw-btn-sm">
            + Add Receptionist
          </button>
        )}
      </div>

      {showAdd && (
        <AddReceptionistForm
          hospitalId={hospitalId}
          departments={departments}
          onSuccess={handleSuccess}
          onCancel={() => setShowAdd(false)}
        />
      )}

      {receptionists.length === 0 && !showAdd ? (
        <div className="zw-card p-8 text-center">
          <div className="text-4xl mb-3">🧑‍💼</div>
          <p className="font-semibold text-slate-600 mb-1">No receptionists yet</p>
          <p className="text-sm text-slate-400 mb-4">Receptionists manage walk-ins and token approvals</p>
          <button onClick={() => setShowAdd(true)} className="zw-btn zw-btn-primary zw-btn-sm">
            Add First Receptionist
          </button>
        </div>
      ) : (
        <div className="space-y-2 stagger-children">
          {receptionists.map(user => (
            <ReceptionistCard key={user.id} user={user} departments={departments} />
          ))}
        </div>
      )}
    </div>
  );
}
