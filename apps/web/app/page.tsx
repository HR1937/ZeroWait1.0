"use client";
import { useEffect, useState } from "react";
import Link from "next/link";

const stats = [
  { label: "Tokens Processed", value: "1.2M+", icon: "🎫" },
  { label: "Wait Time Reduced", value: "65%", icon: "⏱️" },
  { label: "Daily Active Staff", value: "850+", icon: "👨‍⚕️" },
  { label: "Uptime", value: "99.9%", icon: "⚡" },
];

const features = [
  { title: "Live Queue Orchestration", desc: "Real-time sync between reception, doctors, and patients. Zero lag.", icon: "📡" },
  { title: "Dynamic EWT Engine", desc: "Break-aware, emergency-aware estimated wait time calculation.", icon: "🧠" },
  { title: "Automated Patient Flow", desc: "Automated 'leave-now' alerts and token status updates via SMS/Push.", icon: "📍" },
  { title: "Operational Control Center", desc: "Granular control over schedules, feature toggles, and staff permissions.", icon: "🎛️" },
  { title: "Digital Prescription Sync", desc: "Seamless digital prescription drafting directly linked to the visit.", icon: "💊" },
  { title: "AI-Powered Consultation", desc: "Automated Gemini-powered visit summaries for faster throughput.", icon: "✨" },
];

export default function HomePage() {
  const [scrolled, setScrolled] = useState(false);

  useEffect(() => {
    const handler = () => setScrolled(window.scrollY > 20);
    window.addEventListener("scroll", handler);
    return () => window.removeEventListener("scroll", handler);
  }, []);

  return (
    <div className="min-h-screen bg-slate-50">

      {/* NAVBAR */}
      <nav className={`fixed top-0 w-full z-50 transition-all duration-300 ${scrolled ? "bg-white/95 backdrop-blur shadow-sm border-b border-slate-100" : "bg-transparent"}`}>
        <div className="max-w-6xl mx-auto px-4 py-4 flex items-center justify-between">
          <div className="flex items-center gap-2">
            <div className="w-8 h-8 bg-teal-600 rounded-lg flex items-center justify-center text-white font-bold text-sm shadow-sm">ZW</div>
            <span className="text-xl font-bold text-slate-800 tracking-tight">ZeroWait</span>
          </div>
          <div className="hidden md:flex items-center gap-8 text-sm font-medium text-slate-500">
            <a href="#platform" className="hover:text-slate-900 transition-colors">Platform</a>
            <a href="#infrastructure" className="hover:text-slate-900 transition-colors">Infrastructure</a>
            <a href="#security" className="hover:text-slate-900 transition-colors">Security</a>
          </div>
          <div className="flex items-center gap-4">
            <Link href="/login" className="text-sm font-semibold text-slate-600 hover:text-slate-900 transition-colors">
              Staff Login
            </Link>
            <Link href="/login" className="bg-slate-900 text-white text-sm px-5 py-2.5 rounded-lg hover:bg-slate-800 transition-all font-medium shadow-sm flex items-center gap-2">
              <span>Admin Console</span>
              <span className="text-slate-400">→</span>
            </Link>
          </div>
        </div>
      </nav>

      {/* HERO */}
      <section className="pt-40 pb-20 px-4 text-center">
        <div className="max-w-4xl mx-auto">
          <div className="inline-flex items-center gap-2 bg-slate-100 text-slate-600 text-xs font-semibold uppercase tracking-widest px-4 py-1.5 rounded-full mb-8 border border-slate-200">
            <span className="w-1.5 h-1.5 bg-teal-500 rounded-full animate-pulse" />
            System Operational
          </div>
          <h1 className="text-5xl md:text-6xl font-extrabold text-slate-900 leading-tight mb-6 tracking-tight">
            The Realtime Healthcare <br />
            <span className="text-teal-600">Operating System</span>
          </h1>
          <p className="text-lg md:text-xl text-slate-500 mb-10 max-w-2xl mx-auto leading-relaxed">
            ZeroWait provides the mission-critical infrastructure to coordinate queues, staff, and patient flow across your entire hospital in real time.
          </p>
          <div className="flex flex-col sm:flex-row gap-4 justify-center items-center">
            <Link href="/login" className="bg-teal-600 text-white px-8 py-3.5 rounded-xl text-base font-semibold hover:bg-teal-700 transition-all shadow-sm flex items-center gap-2 w-full sm:w-auto justify-center">
              Enter Admin Console
            </Link>
            <a href="#infrastructure" className="bg-white border border-slate-200 text-slate-700 px-8 py-3.5 rounded-xl text-base font-semibold hover:border-slate-300 hover:bg-slate-50 transition-all flex items-center gap-2 w-full sm:w-auto justify-center">
              View Infrastructure
            </a>
          </div>
        </div>
      </section>

      {/* STATS */}
      <section className="py-16 px-4 bg-white border-y border-slate-100">
        <div className="max-w-5xl mx-auto grid grid-cols-2 md:grid-cols-4 gap-8">
          {stats.map((s) => (
            <div key={s.label} className="text-center">
              <div className="text-2xl mb-3 opacity-80">{s.icon}</div>
              <div className="text-3xl font-bold text-slate-800 tracking-tight">{s.value}</div>
              <div className="text-xs font-semibold uppercase tracking-wider text-slate-400 mt-2">{s.label}</div>
            </div>
          ))}
        </div>
      </section>

      {/* PLATFORM MODULES */}
      <section id="platform" className="py-24 px-4 bg-slate-50">
        <div className="max-w-6xl mx-auto">
          <div className="mb-16 max-w-2xl">
            <h2 className="text-3xl font-bold text-slate-900 mb-4 tracking-tight">Modular coordination</h2>
            <p className="text-slate-500 leading-relaxed">
              ZeroWait separates hospital operations into focused, high-performance interfaces designed strictly for their specific roles.
            </p>
          </div>
          
          <div className="grid grid-cols-1 md:grid-cols-3 gap-6">
            <div className="bg-white p-8 rounded-2xl border border-slate-200 shadow-sm">
              <div className="w-12 h-12 bg-slate-100 text-slate-700 rounded-xl flex items-center justify-center text-xl mb-6">🎛️</div>
              <h3 className="text-lg font-bold text-slate-900 mb-2">Admin Control Center</h3>
              <p className="text-sm text-slate-500 leading-relaxed">
                Centralized dashboard to configure departments, manage staff credentials, and adjust queue algorithms in real time.
              </p>
            </div>
            <div className="bg-white p-8 rounded-2xl border border-slate-200 shadow-sm">
              <div className="w-12 h-12 bg-teal-50 text-teal-700 rounded-xl flex items-center justify-center text-xl mb-6">⚡</div>
              <h3 className="text-lg font-bold text-slate-900 mb-2">Receptionist Console</h3>
              <p className="text-sm text-slate-500 leading-relaxed">
                High-speed, low-click interface for processing walk-ins, approving virtual requests, and handling emergencies.
              </p>
            </div>
            <div className="bg-white p-8 rounded-2xl border border-slate-200 shadow-sm">
              <div className="w-12 h-12 bg-blue-50 text-blue-700 rounded-xl flex items-center justify-center text-xl mb-6">👨‍⚕️</div>
              <h3 className="text-lg font-bold text-slate-900 mb-2">Doctor Terminal</h3>
              <p className="text-sm text-slate-500 leading-relaxed">
                Distraction-free consultation view with integrated AI summaries and live queue visibility.
              </p>
            </div>
          </div>
        </div>
      </section>

      {/* INFRASTRUCTURE */}
      <section id="infrastructure" className="py-24 px-4 bg-white border-t border-slate-100">
        <div className="max-w-6xl mx-auto">
          <div className="text-center mb-16">
            <h2 className="text-3xl font-bold text-slate-900 mb-4 tracking-tight">Enterprise Infrastructure</h2>
            <p className="text-slate-500 max-w-2xl mx-auto leading-relaxed">
              Engineered for absolute reliability. Our architecture ensures that queue state is synchronized instantaneously across all terminals.
            </p>
          </div>
          <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-6">
            {features.map((f) => (
              <div key={f.title} className="p-6 border border-slate-100 rounded-2xl hover:border-teal-200 hover:bg-teal-50/30 transition-all group">
                <div className="text-2xl mb-4 opacity-80">{f.icon}</div>
                <h3 className="text-base font-bold text-slate-800 mb-2">{f.title}</h3>
                <p className="text-slate-500 text-sm leading-relaxed">{f.desc}</p>
              </div>
            ))}
          </div>
        </div>
      </section>

      {/* FOOTER */}
      <footer className="bg-slate-900 pt-16 pb-8 px-4">
        <div className="max-w-6xl mx-auto flex flex-col md:flex-row items-center justify-between gap-6 border-b border-slate-800 pb-8 mb-8">
          <div className="flex items-center gap-2">
            <div className="w-8 h-8 bg-teal-600 rounded-lg flex items-center justify-center text-white font-bold text-xs shadow-sm">ZW</div>
            <span className="text-white font-bold text-lg tracking-tight">ZeroWait</span>
          </div>
          <div className="flex gap-6 text-sm font-medium text-slate-400">
            <a href="#" className="hover:text-white transition-colors">Documentation</a>
            <a href="#" className="hover:text-white transition-colors">API Reference</a>
            <a href="#" className="hover:text-white transition-colors">System Status</a>
          </div>
        </div>
        <div className="max-w-6xl mx-auto text-center md:text-left text-xs text-slate-600 font-medium">
          <p>© 2026 ZeroWait Infrastructure. All rights reserved.</p>
        </div>
      </footer>
    </div>
  );
}
