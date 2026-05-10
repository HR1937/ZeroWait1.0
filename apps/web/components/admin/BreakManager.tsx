"use client";
import { DoctorBreak } from "./types";
import { cn } from "@/lib/utils";

interface Props {
  breaks: DoctorBreak[];
  onChange: (breaks: DoctorBreak[]) => void;
}

function newBreak(): DoctorBreak {
  return { label: "Lunch Break", startTime: "13:00", endTime: "14:00" };
}

export default function BreakManager({ breaks, onChange }: Props) {
  function add() {
    onChange([...breaks, newBreak()]);
  }

  function remove(idx: number) {
    onChange(breaks.filter((_, i) => i !== idx));
  }

  function update(idx: number, field: keyof DoctorBreak, value: string) {
    onChange(breaks.map((b, i) => i === idx ? { ...b, [field]: value } : b));
  }

  return (
    <div className="space-y-2">
      <div className="flex items-center justify-between">
        <p className="text-xs font-semibold text-slate-500">Break windows</p>
        <button
          type="button"
          onClick={add}
          className="text-xs text-teal-600 hover:text-teal-700 font-semibold flex items-center gap-1 transition-colors"
        >
          + Add break
        </button>
      </div>

      {breaks.length === 0 && (
        <p className="text-xs text-slate-400 italic">No breaks configured — doctor available all shift</p>
      )}

      {breaks.map((b, i) => (
        <div key={i} className="flex items-center gap-2 bg-orange-50 border border-orange-100 rounded-xl px-3 py-2">
          <input
            value={b.label}
            onChange={e => update(i, "label", e.target.value)}
            placeholder="Break label"
            className="text-xs font-medium text-orange-800 bg-transparent border-none outline-none flex-1 min-w-0"
          />
          <input
            type="time"
            value={b.startTime}
            onChange={e => update(i, "startTime", e.target.value)}
            className="zw-input py-1.5 px-2 text-sm w-24"
          />
          <span className="text-xs text-slate-400">–</span>
          <input
            type="time"
            value={b.endTime}
            onChange={e => update(i, "endTime", e.target.value)}
            className="zw-input py-1.5 px-2 text-sm w-24"
          />
          <button
            type="button"
            onClick={() => remove(i)}
            className="w-6 h-6 flex items-center justify-center text-slate-300 hover:text-red-400 transition-colors flex-shrink-0"
          >
            ✕
          </button>
        </div>
      ))}
    </div>
  );
}
