"use client";
import { useState } from "react";
import api from "@/lib/api";
import { Button } from "@/components/ui/Button";
import type { Department } from "./types";

interface Props {
  hospitalId: string;
  departments: Department[];
  onRefresh: () => void;
}

function DeptCard({ dept }: { dept: Department }) {
  return (
    <div className="zw-card p-4 flex items-center gap-4 group">
      <div className="w-10 h-10 bg-teal-50 rounded-xl flex items-center justify-center text-lg flex-shrink-0">
        🏢
      </div>
      <div className="flex-1 min-w-0">
        <p className="font-semibold text-slate-800 text-sm">{dept.name}</p>
        {dept.description && (
          <p className="text-xs text-slate-400 mt-0.5 truncate">{dept.description}</p>
        )}
      </div>
      <div className="flex items-center gap-3 flex-shrink-0">
        <div className="text-right">
          <p className="text-lg font-black text-slate-800">{dept._count.doctors}</p>
          <p className="text-[10px] text-slate-400">doctors</p>
        </div>
      </div>
    </div>
  );
}

interface AddDeptFormProps {
  hospitalId: string;
  onSuccess: () => void;
  onCancel: () => void;
}

function AddDeptForm({ hospitalId, onSuccess, onCancel }: AddDeptFormProps) {
  const [name, setName] = useState("");
  const [description, setDescription] = useState("");
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState("");

  async function submit(e: React.FormEvent) {
    e.preventDefault();
    if (!name.trim()) return;
    setLoading(true); setError("");
    try {
      await api.post(`/admin/hospitals/${hospitalId}/departments`, {
        name: name.trim(),
        description: description.trim() || undefined,
      });
      onSuccess();
    } catch (err: unknown) {
      setError((err as { response?: { data?: { error?: string } } }).response?.data?.error ?? "Failed to create department");
    } finally {
      setLoading(false);
    }
  }

  return (
    <form onSubmit={submit} className="zw-card p-4 border-2 border-dashed border-teal-200 bg-teal-50/30 animate-fadeIn">
      <p className="text-sm font-semibold text-slate-700 mb-3">New Department</p>
      {error && (
        <div className="bg-red-50 border border-red-200 rounded-xl px-3 py-2 mb-3 text-xs text-red-600">{error}</div>
      )}
      <div className="space-y-3">
        <div>
          <label className="zw-label mb-1.5 block">Department name *</label>
          <input
            value={name}
            onChange={e => setName(e.target.value)}
            required
            autoFocus
            placeholder="e.g. Cardiology, Orthopaedics…"
            className="zw-input"
          />
        </div>
        <div>
          <label className="zw-label mb-1.5 block">Description</label>
          <input
            value={description}
            onChange={e => setDescription(e.target.value)}
            placeholder="Brief description (optional)"
            className="zw-input"
          />
        </div>
        <div className="flex gap-2 pt-1">
          <button type="button" onClick={onCancel} className="zw-btn zw-btn-ghost zw-btn-sm flex-1">Cancel</button>
          <Button type="submit" size="sm" loading={loading} className="flex-1">Create Department</Button>
        </div>
      </div>
    </form>
  );
}

export default function DepartmentTab({ hospitalId, departments, onRefresh }: Props) {
  const [showAdd, setShowAdd] = useState(false);

  function handleSuccess() {
    setShowAdd(false);
    onRefresh();
  }

  return (
    <div className="space-y-4">
      {/* Header row */}
      <div className="flex items-center justify-between">
        <div>
          <p className="font-semibold text-slate-800">Departments</p>
          <p className="text-xs text-slate-400 mt-0.5">{departments.length} configured</p>
        </div>
        {!showAdd && (
          <button
            onClick={() => setShowAdd(true)}
            className="zw-btn zw-btn-primary zw-btn-sm"
          >
            + Add Department
          </button>
        )}
      </div>

      {/* Add form */}
      {showAdd && (
        <AddDeptForm
          hospitalId={hospitalId}
          onSuccess={handleSuccess}
          onCancel={() => setShowAdd(false)}
        />
      )}

      {/* Department cards */}
      {departments.length === 0 && !showAdd ? (
        <div className="zw-card p-8 text-center">
          <div className="text-4xl mb-3">🏢</div>
          <p className="font-semibold text-slate-600 mb-1">No departments yet</p>
          <p className="text-sm text-slate-400 mb-4">Create departments before adding doctors</p>
          <button onClick={() => setShowAdd(true)} className="zw-btn zw-btn-primary zw-btn-sm">
            Add First Department
          </button>
        </div>
      ) : (
        <div className="space-y-2 stagger-children">
          {departments.map(dept => (
            <DeptCard key={dept.id} dept={dept} />
          ))}
        </div>
      )}
    </div>
  );
}
