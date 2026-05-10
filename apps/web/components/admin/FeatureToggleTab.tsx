"use client";
import { useState, useCallback } from "react";
import api from "@/lib/api";
import { cn } from "@/lib/utils";
import type { FeatureToggle } from "./types";

interface FeatureConfig {
  key: keyof FeatureToggle;
  label: string;
  description: string;
  icon: string;
  category: string;
}

const FEATURES: FeatureConfig[] = [
  // Clinical
  { key: "digitalPrescriptions", label: "Digital Prescriptions", description: "Doctors can issue digital prescriptions after consultation", icon: "📋", category: "Clinical" },
  { key: "aiSummaries",          label: "AI Visit Summaries",    description: "Auto-generate consultation summaries using AI", icon: "🤖", category: "Clinical" },
  { key: "digitalCaseCards",     label: "Digital Case Cards",    description: "Full case history accessible to doctors", icon: "🗂️", category: "Clinical" },
  // Queue
  { key: "queueSwapping",        label: "Token Swapping",        description: "Patients can swap queue positions with others", icon: "🔄", category: "Queue" },
  { key: "locationAwareAlerts",  label: "Leave-Now Alerts",      description: "Notify patients when to leave based on location", icon: "📍", category: "Queue" },
  // Payments
  { key: "onlinePayments",       label: "Online Payments",       description: "Accept digital consultation fees via Razorpay", icon: "💳", category: "Payments" },
  { key: "walkInRequiresPayment",label: "Walk-in Payment Gate",  description: "Walk-in tokens require payment before confirmation", icon: "🚪", category: "Payments" },
  // Communication
  { key: "smsNotifications",     label: "SMS Notifications",     description: "Send token, queue, and payment SMS to patients", icon: "📱", category: "Communication" },
  { key: "reviews",              label: "Patient Reviews",       description: "Patients can rate and review consultations", icon: "⭐", category: "Communication" },
  { key: "conversationRecording",label: "Conversation Recording", description: "Record consultation summaries for case history", icon: "🎙️", category: "Communication" },
  // Camps
  { key: "campSystem",           label: "Health Camp Portal",    description: "Manage health camp registrations and queues", icon: "⛺", category: "Camps" },
];

const CATEGORIES = ["Clinical", "Queue", "Payments", "Communication", "Camps"];

interface ToggleSwitchProps {
  enabled: boolean;
  onChange: (val: boolean) => void;
  saving: boolean;
}

function ToggleSwitch({ enabled, onChange, saving }: ToggleSwitchProps) {
  return (
    <button
      type="button"
      onClick={() => !saving && onChange(!enabled)}
      disabled={saving}
      className={cn(
        "relative w-10 h-5.5 rounded-full transition-all duration-200 flex-shrink-0",
        "focus:outline-none focus:ring-2 focus:ring-teal-400 focus:ring-offset-2",
        enabled ? "bg-teal-500" : "bg-slate-200",
        saving && "opacity-50 cursor-not-allowed"
      )}
      style={{ height: "22px", width: "40px" }}
      aria-checked={enabled}
      role="switch"
    >
      <span className={cn(
        "absolute top-0.5 w-4.5 h-4.5 bg-white rounded-full shadow transition-transform duration-200",
        "left-0.5",
        enabled ? "translate-x-[18px]" : "translate-x-0"
      )} style={{ width: "18px", height: "18px", top: "2px", left: "2px" }} />
    </button>
  );
}

interface Props {
  hospitalId: string;
  features: FeatureToggle;
  onUpdate: (updated: FeatureToggle) => void;
}

export default function FeatureToggleTab({ hospitalId, features, onUpdate }: Props) {
  const [saving, setSaving] = useState<string | null>(null);
  const [toast, setToast] = useState<{ key: string; label: string; enabled: boolean } | null>(null);

  const toggle = useCallback(async (key: keyof FeatureToggle, value: boolean) => {
    setSaving(key);
    // Optimistic update
    const optimistic = { ...features, [key]: value };
    onUpdate(optimistic);
    try {
      const { data } = await api.patch(`/admin/hospitals/${hospitalId}/features`, { [key]: value });
      onUpdate(data.data);
      const feat = FEATURES.find(f => f.key === key);
      setToast({ key, label: feat?.label ?? key, enabled: value });
      setTimeout(() => setToast(t => t?.key === key ? null : t), 2500);
    } catch {
      // Revert on error
      onUpdate(features);
    } finally {
      setSaving(null);
    }
  }, [features, hospitalId, onUpdate]);

  const enabledCount = FEATURES.filter(f => features[f.key] === true).length;

  return (
    <div className="space-y-5">
      {/* Header */}
      <div className="flex items-center justify-between">
        <div>
          <p className="font-semibold text-slate-800">Feature Toggles</p>
          <p className="text-xs text-slate-400 mt-0.5">{enabledCount} of {FEATURES.length} features enabled</p>
        </div>
        {/* Progress bar */}
        <div className="w-24">
          <div className="zw-progress-track">
            <div className="zw-progress-fill" style={{ width: `${(enabledCount / FEATURES.length) * 100}%` }} />
          </div>
        </div>
      </div>

      {/* Toast notification */}
      {toast && (
        <div className="bg-teal-50 border border-teal-200 rounded-xl px-4 py-2.5 flex items-center gap-2 animate-fadeIn">
          <span className="text-teal-600 text-sm">{toast.enabled ? "✓" : "○"}</span>
          <p className="text-sm text-teal-800 font-medium">
            <span className="font-bold">{toast.label}</span> {toast.enabled ? "enabled" : "disabled"}
          </p>
        </div>
      )}

      {/* Features by category */}
      {CATEGORIES.map(category => {
        const catFeatures = FEATURES.filter(f => f.category === category);
        return (
          <div key={category}>
            <p className="zw-label mb-2">{category}</p>
            <div className="space-y-2">
              {catFeatures.map(feat => {
                const enabled = features[feat.key] as boolean;
                const isSaving = saving === feat.key;
                return (
                  <div
                    key={feat.key}
                    className={cn(
                      "zw-card p-4 flex items-center gap-4 transition-all",
                      enabled ? "border-teal-100" : ""
                    )}
                  >
                    <div className={cn(
                      "w-10 h-10 rounded-xl flex items-center justify-center text-xl flex-shrink-0 transition-colors",
                      enabled ? "bg-teal-50" : "bg-slate-100"
                    )}>
                      {feat.icon}
                    </div>
                    <div className="flex-1 min-w-0">
                      <p className={cn("text-sm font-semibold", enabled ? "text-slate-800" : "text-slate-500")}>
                        {feat.label}
                      </p>
                      <p className="text-xs text-slate-400 mt-0.5 leading-relaxed">{feat.description}</p>
                    </div>
                    <ToggleSwitch
                      enabled={enabled}
                      onChange={val => toggle(feat.key, val)}
                      saving={isSaving}
                    />
                  </div>
                );
              })}
            </div>
          </div>
        );
      })}
    </div>
  );
}
