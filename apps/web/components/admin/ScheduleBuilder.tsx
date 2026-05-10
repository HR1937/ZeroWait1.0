"use client";
import { Schedule, DoctorBreak } from "./types";
import { cn } from "@/lib/utils";

const DAYS = ["Sun", "Mon", "Tue", "Wed", "Thu", "Fri", "Sat"];

interface Props {
  schedules: Schedule[];
  onChange: (schedules: Schedule[]) => void;
}

export default function ScheduleBuilder({ schedules, onChange }: Props) {
  const activeDays = new Set(schedules.map(s => s.dayOfWeek));

  function toggleDay(day: number) {
    if (activeDays.has(day)) {
      onChange(schedules.filter(s => s.dayOfWeek !== day));
    } else {
      onChange([...schedules, { dayOfWeek: day, startTime: "09:00", endTime: "17:00" }]);
    }
  }

  function updateTime(day: number, field: "startTime" | "endTime", value: string) {
    onChange(schedules.map(s => s.dayOfWeek === day ? { ...s, [field]: value } : s));
  }

  const sorted = [...schedules].sort((a, b) => a.dayOfWeek - b.dayOfWeek);

  return (
    <div className="space-y-3">
      {/* Day pill toggles */}
      <div>
        <p className="text-xs font-semibold text-slate-500 mb-2">Working days</p>
        <div className="flex gap-1.5 flex-wrap">
          {DAYS.map((d, i) => (
            <button
              key={i}
              type="button"
              onClick={() => toggleDay(i)}
              className={cn(
                "px-3 py-1.5 rounded-lg text-xs font-semibold border transition-all",
                activeDays.has(i)
                  ? "bg-teal-600 text-white border-teal-600"
                  : "bg-white text-slate-500 border-slate-200 hover:border-teal-300 hover:text-teal-600"
              )}
            >
              {d}
            </button>
          ))}
        </div>
      </div>

      {/* Time ranges for active days */}
      {sorted.length > 0 && (
        <div className="space-y-2">
          <p className="text-xs font-semibold text-slate-500">Hours per day</p>
          {sorted.map(s => (
            <div key={s.dayOfWeek} className="flex items-center gap-2 bg-slate-50 rounded-xl px-3 py-2">
              <span className="text-xs font-bold text-teal-700 w-8">{DAYS[s.dayOfWeek]}</span>
              <input
                type="time"
                value={s.startTime}
                onChange={e => updateTime(s.dayOfWeek, "startTime", e.target.value)}
                className="zw-input py-1.5 px-2 text-sm flex-1"
              />
              <span className="text-xs text-slate-400">to</span>
              <input
                type="time"
                value={s.endTime}
                onChange={e => updateTime(s.dayOfWeek, "endTime", e.target.value)}
                className="zw-input py-1.5 px-2 text-sm flex-1"
              />
            </div>
          ))}
        </div>
      )}

      {sorted.length === 0 && (
        <p className="text-xs text-slate-400 italic">Select at least one working day</p>
      )}
    </div>
  );
}
