"use client";
import { useEffect, Suspense } from "react";
import { useSearchParams, useRouter } from "next/navigation";

function OAuthCallbackHandler() {
  const params = useSearchParams();
  const router = useRouter();

  useEffect(() => {
    const error = params.get("error");
    const dataStr = params.get("data");

    if (error) { router.replace(`/login?error=${encodeURIComponent(error)}`); return; }
    if (!dataStr) { router.replace("/login?error=missing_data"); return; }

    try {
      const data = JSON.parse(decodeURIComponent(dataStr));
      localStorage.setItem("accessToken", data.accessToken);
      localStorage.setItem("userId", data.user.id);
      localStorage.setItem("userRole", data.user.role);
      if (data.user.hospitalId) localStorage.setItem("hospitalId", data.user.hospitalId);

      const role = data.user.role;
      if      (role === "PATIENT")       router.replace("/patient/dashboard");
      else if (role === "RECEPTIONIST")  router.replace("/receptionist/dashboard");
      else if (role === "DOCTOR")        router.replace("/doctor/dashboard");
      else if (role === "OWNER")         router.replace("/owner/analytics");
      else if (role === "ADMIN")         router.replace("/admin");
      else                               router.replace("/patient/dashboard");
    } catch {
      router.replace("/login?error=auth_failed");
    }
  }, []);

  return (
    <div className="min-h-screen bg-slate-50 flex items-center justify-center">
      <div className="text-center">
        <div className="w-16 h-16 bg-teal-100 rounded-2xl flex items-center justify-center text-3xl mx-auto mb-4 animate-pulse-soft">🔐</div>
        <h2 className="text-lg font-semibold text-slate-700">Signing you in…</h2>
        <p className="text-sm text-slate-400 mt-1">Just a moment</p>
        <div className="mt-4 flex justify-center gap-1">
          <span className="loading-dot text-teal-500" />
          <span className="loading-dot text-teal-500" />
          <span className="loading-dot text-teal-500" />
        </div>
      </div>
    </div>
  );
}

export default function OAuthCallback() {
  return <Suspense fallback={
    <div className="min-h-screen bg-slate-50 flex items-center justify-center">
      <div className="text-3xl animate-pulse-soft">🔐</div>
    </div>
  }><OAuthCallbackHandler /></Suspense>;
}
