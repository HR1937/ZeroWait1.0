"use client";
import { Suspense, useEffect, useState } from "react";
import { useSearchParams, useRouter } from "next/navigation";
import { PatientNav } from "@/components/layout/PatientNav";
import { Button } from "@/components/ui/Button";
import Link from "next/link";

function ConfirmContent() {
  const params = useSearchParams();
  const router = useRouter();
  const tokenId = params.get("tokenId");
  const [countdown, setCountdown] = useState(5);

  useEffect(() => {
    const t = setInterval(() => {
      setCountdown(c => {
        if (c <= 1) { clearInterval(t); router.push(`/patient/queue/${tokenId}`); return 0; }
        return c - 1;
      });
    }, 1000);
    return () => clearInterval(t);
  }, [tokenId, router]);

  return (
    <div className="min-h-screen bg-slate-50 flex flex-col">
      <PatientNav />
      <div className="flex-1 flex items-center justify-center p-4 pb-24 md:pb-8 md:ml-56">
        <div className="zw-container-sm w-full">
          <div className="zw-card p-8 text-center animate-slideUp">
            {/* Success animation */}
            <div className="w-20 h-20 bg-teal-100 rounded-full flex items-center justify-center mx-auto mb-6" style={{ animation: "tokenGlow 2.5s ease-in-out infinite" }}>
              <span className="text-4xl">✓</span>
            </div>
            <h1 className="text-2xl font-bold text-slate-800 mb-2">Token Requested!</h1>
            <p className="text-slate-500 mb-6">
              Your request has been submitted. A receptionist will review and assign you to a doctor.
            </p>

            <div className="bg-teal-50 border border-teal-100 rounded-xl p-4 mb-6">
              <p className="text-sm text-teal-700">
                📱 You'll receive an SMS once approved with your token number and payment link.
              </p>
            </div>

            <div className="bg-amber-50 border border-amber-100 rounded-xl p-4 mb-8">
              <p className="text-sm text-amber-700">
                <strong>⏰ Next step:</strong> After approval, complete the consultation payment within 3 hours to lock your slot.
              </p>
            </div>

            <Link href={`/patient/queue/${tokenId}`} className="zw-btn zw-btn-primary zw-btn-full zw-btn-lg">
              Track Live Queue
            </Link>
            <p className="text-xs text-slate-400 mt-3">
              Auto-redirecting in {countdown}s…
            </p>
          </div>
        </div>
      </div>
    </div>
  );
}

export default function ConfirmPage() {
  return (
    <Suspense>
      <ConfirmContent />
    </Suspense>
  );
}
