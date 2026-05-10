"use client";
import { useState } from "react";
import api from "@/lib/api";
import { Button } from "@/components/ui/Button";
import { relativeTime } from "@/lib/utils";
import type { AuditLog } from "./types";

const ACTION_META: Record<string, { icon: string; color: string }> = {
  QUEUE_STATUS_ACTIVE:   { icon: "▶", color: "text-green-600" },
  QUEUE_STATUS_PAUSED:   { icon: "⏸", color: "text-amber-600" },
  QUEUE_STATUS_CLOSED:   { icon: "🔒", color: "text-slate-500" },
  EMERGENCY_DELAY_ADDED: { icon: "🚨", color: "text-red-600" },
  FEATURE_UPDATE:        { icon: "⚙️", color: "text-blue-600" },
  DOCTOR_ADDED:          { icon: "👨‍⚕️", color: "text-teal-600" },
  RECEPTIONIST_ADDED:    { icon: "🧑‍💼", color: "text-teal-600" },
  DEPARTMENT_ADDED:      { icon: "🏢", color: "text-slate-600" },
  HOSPITAL_VERIFIED:     { icon: "✓", color: "text-green-600" },
};

function actionMeta(action: string) {
  return ACTION_META[action] ?? { icon: "📋", color: "text-slate-500" };
}

function formatAction(action: string) {
  return action
    .replace(/_/g, " ")
    .toLowerCase()
    .replace(/\b\w/g, c => c.toUpperCase());
}

function RolePill({ role }: { role: string }) {
  const colors: Record<string, string> = {
    ADMIN: "bg-red-100 text-red-700",
    OWNER: "bg-purple-100 text-purple-700",
    RECEPTIONIST: "bg-teal-100 text-teal-700",
    DOCTOR: "bg-blue-100 text-blue-700",
  };
  return (
    <span className={`text-[10px] font-bold px-1.5 py-0.5 rounded ${colors[role] ?? "bg-slate-100 text-slate-600"}`}>
      {role}
    </span>
  );
}

interface Props {
  hospitalId: string;
}

export default function AuditTimeline({ hospitalId }: Props) {
  const [logs, setLogs] = useState<AuditLog[]>([]);
  const [loading, setLoading] = useState(false);
  const [loaded, setLoaded] = useState(false);
  const [error, setError] = useState("");

  async function load() {
    setLoading(true); setError("");
    try {
      const { data } = await api.get(`/admin/hospitals/${hospitalId}/audit-logs`);
      setLogs(data.data ?? []);
      setLoaded(true);
    } catch {
      setError("Failed to load audit logs");
    } finally {
      setLoading(false);
    }
  }

  if (!loaded && !loading) {
    return (
      <div className="py-10 text-center">
        <div className="text-3xl mb-3">📋</div>
        <p className="text-sm text-slate-600 font-semibold mb-1">Audit Trail</p>
        <p className="text-xs text-slate-400 mb-4">All configuration and operational changes</p>
        <Button size="sm" onClick={load}>Load Audit Logs</Button>
      </div>
    );
  }

  if (loading) {
    return (
      <div className="space-y-3 py-2">
        {Array.from({ length: 5 }).map((_, i) => (
          <div key={i} className="flex gap-3 items-start">
            <div className="w-7 h-7 rounded-full skeleton flex-shrink-0" />
            <div className="flex-1 space-y-1.5">
              <div className="h-3 w-40 rounded skeleton" />
              <div className="h-2.5 w-24 rounded skeleton" />
            </div>
          </div>
        ))}
      </div>
    );
  }

  if (error) {
    return (
      <div className="py-6 text-center">
        <p className="text-sm text-red-500">{error}</p>
        <button onClick={load} className="zw-btn zw-btn-ghost zw-btn-sm mt-3">Retry</button>
      </div>
    );
  }

  if (logs.length === 0) {
    return (
      <div className="py-10 text-center">
        <div className="text-3xl mb-2">🗒️</div>
        <p className="text-sm text-slate-500">No audit events recorded yet</p>
      </div>
    );
  }

  return (
    <div className="relative">
      {/* Vertical line */}
      <div className="absolute left-3.5 top-3 bottom-3 w-px bg-slate-100" />

      <div className="space-y-1">
        {logs.map((log, i) => {
          const meta = actionMeta(log.action);
          return (
            <div key={log.id} className="flex gap-3 items-start py-2 pl-0 group animate-fadeIn"
              style={{ animationDelay: `${Math.min(i * 30, 300)}ms` }}>
              {/* Icon bubble */}
              <div className={`w-7 h-7 rounded-full bg-white border border-slate-200 flex items-center justify-center text-xs flex-shrink-0 z-10 ${meta.color}`}>
                {meta.icon}
              </div>

              {/* Content */}
              <div className="flex-1 min-w-0 pt-0.5">
                <div className="flex items-center gap-2 flex-wrap">
                  <p className="text-sm font-semibold text-slate-800">{formatAction(log.action)}</p>
                  {log.actor?.role && <RolePill role={log.actor.role} />}
                </div>
                <div className="flex items-center gap-2 mt-0.5">
                  {log.actor?.name && (
                    <span className="text-xs text-slate-500">{log.actor.name}</span>
                  )}
                  <span className="text-xs text-slate-300">·</span>
                  <span className="text-xs text-slate-400">{relativeTime(log.createdAt)}</span>
                </div>
              </div>
            </div>
          );
        })}
      </div>

      <div className="mt-4 pt-4 border-t border-slate-100 flex justify-end">
        <button onClick={load} className="text-xs text-teal-600 hover:text-teal-700 font-medium transition-colors">
          ↻ Refresh
        </button>
      </div>
    </div>
  );
}
