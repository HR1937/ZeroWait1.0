"use client";
import React from "react";
import Link from "next/link";
import { usePathname } from "next/navigation";
import { cn } from "@/lib/utils";

const links = [
  { href: "/patient/dashboard",  icon: "🏠", label: "Home"   },
  { href: "/patient/book",       icon: "➕", label: "Book"   },
  { href: "/patient/visits",     icon: "📋", label: "Visits" },
  { href: "/patient/camps",      icon: "⛺", label: "Camps"  },
];

export function PatientNav() {
  const path = usePathname();

  return (
    <>
      {/* Top logo bar */}
      <header className="zw-nav px-4 py-3 flex items-center justify-between">
        <div className="flex items-center gap-2">
          <div className="w-8 h-8 bg-teal-600 rounded-lg flex items-center justify-center text-white font-bold text-sm select-none">ZW</div>
          <span className="font-semibold text-slate-800 text-base">ZeroWait</span>
        </div>
        <div className="flex items-center gap-2">
          <div className="w-8 h-8 rounded-full bg-teal-100 text-teal-600 flex items-center justify-center text-sm font-semibold">
            P
          </div>
        </div>
      </header>

      {/* Bottom nav (mobile-first) */}
      <nav className="fixed bottom-0 left-0 right-0 z-40 bg-white border-t border-slate-100 safe-bottom md:hidden">
        <div className="flex">
          {links.map((link) => {
            const active = path.startsWith(link.href);
            return (
              <Link key={link.href} href={link.href}
                className={cn("flex-1 flex flex-col items-center gap-0.5 py-2.5 text-center transition-colors",
                  active ? "text-teal-600" : "text-slate-400 hover:text-slate-600")}>
                <span className="text-xl leading-none">{link.icon}</span>
                <span className="text-[11px] font-medium">{link.label}</span>
                {active && <span className="absolute bottom-0 w-6 h-0.5 bg-teal-500 rounded-full" />}
              </Link>
            );
          })}
        </div>
      </nav>

      {/* Desktop sidebar (hidden on mobile) */}
      <aside className="hidden md:flex flex-col w-56 bg-white border-r border-slate-100 fixed left-0 top-0 bottom-0 z-30 py-6 px-3">
        <div className="flex items-center gap-2 px-3 mb-8">
          <div className="w-8 h-8 bg-teal-600 rounded-lg flex items-center justify-center text-white font-bold text-sm">ZW</div>
          <span className="font-semibold text-slate-800">ZeroWait</span>
        </div>
        <nav className="flex flex-col gap-1 flex-1">
          {links.map((link) => {
            const active = path.startsWith(link.href);
            return (
              <Link key={link.href} href={link.href}
                className={cn("flex items-center gap-3 px-3 py-2.5 rounded-xl text-sm font-medium transition-colors",
                  active ? "bg-teal-50 text-teal-700" : "text-slate-500 hover:bg-slate-50 hover:text-slate-700")}>
                <span className="text-base leading-none">{link.icon}</span>
                {link.label}
              </Link>
            );
          })}
        </nav>
        <div className="px-3 pt-4 border-t border-slate-100">
          <div className="flex items-center gap-3">
            <div className="w-8 h-8 rounded-full bg-teal-100 text-teal-600 flex items-center justify-center text-sm font-semibold">P</div>
            <div>
              <p className="text-xs font-medium text-slate-700">Patient</p>
              <p className="text-[11px] text-slate-400">Logged in</p>
            </div>
          </div>
        </div>
      </aside>
    </>
  );
}
