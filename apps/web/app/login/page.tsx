"use client";
import { useState, useEffect, Suspense } from "react";
import api from "@/lib/api";
import { useRouter, useSearchParams } from "next/navigation";
import Link from "next/link";

function LoginContent() {
  const router = useRouter();
  const searchParams = useSearchParams();
  const [tab, setTab] = useState<"patient" | "staff">("patient");
  const [email, setEmail] = useState("");
  const [password, setPassword] = useState("");
  const [error, setError] = useState("");
  const [loading, setLoading] = useState(false);

  useEffect(() => {
    const errParam = searchParams.get("error");
    if (errParam) {
      if (errParam === "redirect_uri_mismatch") {
        setError("Developer configuration error: Google Redirect URI mismatch. Please ensure your Google Cloud Console has the exact callback URL configured.");
      } else {
        setError(`Authentication error: ${errParam.replace(/_/g, " ")}`);
      }
    }
  }, [searchParams]);

  async function handleGoogleLogin() {
    // Google OAuth — redirect to backend which handles OAuth flow
    window.location.href = `${process.env.NEXT_PUBLIC_API_URL}/auth/google`;
  }

  async function handleStaffLogin(e: React.FormEvent) {
    e.preventDefault();
    setLoading(true); setError("");
    try {
      const { data } = await api.post("/auth/login", { email, password });
      localStorage.setItem("accessToken", data.data.accessToken);
      const role = data.data.user.role;
      if (role === "RECEPTIONIST") router.push("/receptionist/dashboard");
      else if (role === "DOCTOR") router.push("/doctor/dashboard");
      else if (role === "OWNER") router.push("/owner/analytics");
      else if (role === "ADMIN") router.push("/admin");
      else router.push("/patient/dashboard");
    } catch (err: unknown) {
      setError((err as { response?: { data?: { error?: string } } }).response?.data?.error ?? "Login failed");
    } finally { setLoading(false); }
  }

  return (
    <div className="min-h-screen bg-gradient-to-br from-teal-50 via-slate-50 to-sky-50 flex items-center justify-center p-4">
      <div className="w-full max-w-md">
        {/* Logo */}
        <div className="text-center mb-8">
          <Link href="/" className="inline-flex items-center gap-2">
            <div className="w-10 h-10 bg-teal-600 rounded-xl flex items-center justify-center text-white font-bold">ZW</div>
            <span className="text-2xl font-bold text-slate-800">ZeroWait</span>
          </Link>
          <p className="text-slate-500 mt-2 text-sm">Healthcare, without the waiting</p>
        </div>

        <div className="bg-white rounded-2xl shadow-sm border border-slate-100 p-8">
          {/* Tabs */}
          <div className="flex bg-slate-100 rounded-lg p-1 mb-8">
            <button onClick={() => setTab("patient")} className={`flex-1 py-2 text-sm font-medium rounded-md transition-all ${tab === "patient" ? "bg-white text-teal-600 shadow-sm" : "text-slate-500 hover:text-slate-700"}`}>
              Patient
            </button>
            <button onClick={() => setTab("staff")} className={`flex-1 py-2 text-sm font-medium rounded-md transition-all ${tab === "staff" ? "bg-white text-teal-600 shadow-sm" : "text-slate-500 hover:text-slate-700"}`}>
              Hospital Staff
            </button>
          </div>

          {tab === "patient" ? (
            <div className="space-y-4">
              <div className="text-center mb-6">
                <h2 className="text-xl font-semibold text-slate-800">Welcome back</h2>
                <p className="text-sm text-slate-500 mt-1">Sign in with your Google account</p>
              </div>
              <button
                onClick={handleGoogleLogin}
                className="w-full flex items-center justify-center gap-3 border border-slate-200 rounded-xl py-4 text-slate-700 font-medium hover:bg-slate-50 hover:border-teal-300 transition-all text-lg"
              >
                <svg className="w-6 h-6" viewBox="0 0 24 24">
                  <path fill="#4285F4" d="M22.56 12.25c0-.78-.07-1.53-.2-2.25H12v4.26h5.92c-.26 1.37-1.04 2.53-2.21 3.31v2.77h3.57c2.08-1.92 3.28-4.74 3.28-8.09z" />
                  <path fill="#34A853" d="M12 23c2.97 0 5.46-.98 7.28-2.66l-3.57-2.77c-.98.66-2.23 1.06-3.71 1.06-2.86 0-5.29-1.93-6.16-4.53H2.18v2.84C3.99 20.53 7.7 23 12 23z" />
                  <path fill="#FBBC05" d="M5.84 14.09c-.22-.66-.35-1.36-.35-2.09s.13-1.43.35-2.09V7.07H2.18C1.43 8.55 1 10.22 1 12s.43 3.45 1.18 4.93l2.85-2.22.81-.62z" />
                  <path fill="#EA4335" d="M12 5.38c1.62 0 3.06.56 4.21 1.64l3.15-3.15C17.45 2.09 14.97 1 12 1 7.7 1 3.99 3.47 2.18 7.07l3.66 2.84c.87-2.6 3.3-4.53 6.16-4.53z" />
                </svg>
                Continue with Google
              </button>
              <p className="text-xs text-slate-400 text-center mt-4">
                Long session — you won't need to log in again for months
              </p>
            </div>
          ) : (
            <form onSubmit={handleStaffLogin} className="space-y-5">
              <div className="text-center mb-6">
                <h2 className="text-xl font-semibold text-slate-800">Staff Login</h2>
                <p className="text-sm text-slate-500 mt-1">For receptionists, doctors, and admins</p>
              </div>
              {error && (
                <div className="bg-red-50 border border-red-200 text-red-600 rounded-lg px-4 py-3 text-sm">
                  {error}
                </div>
              )}
              <div>
                <label className="block text-sm font-medium text-slate-700 mb-1.5">Email</label>
                <input
                  type="email" value={email} onChange={(e) => setEmail(e.target.value)}
                  className="w-full border border-slate-200 rounded-xl px-4 py-3 text-slate-800 focus:outline-none focus:ring-2 focus:ring-teal-400 focus:border-transparent text-sm"
                  placeholder="doctor@hospital.com" required
                />
              </div>
              <div>
                <label className="block text-sm font-medium text-slate-700 mb-1.5">Password</label>
                <input
                  type="password" value={password} onChange={(e) => setPassword(e.target.value)}
                  className="w-full border border-slate-200 rounded-xl px-4 py-3 text-slate-800 focus:outline-none focus:ring-2 focus:ring-teal-400 focus:border-transparent text-sm"
                  placeholder="••••••••" required
                />
              </div>
              <button
                type="submit" disabled={loading}
                className="w-full bg-teal-600 text-white py-3.5 rounded-xl font-semibold hover:bg-teal-700 transition-colors disabled:opacity-50"
              >
                {loading ? "Signing in..." : "Sign In"}
              </button>
            </form>
          )}
        </div>
      </div>
    </div>
  );
}

export default function LoginPage() {
  return (
    <Suspense fallback={<div className="min-h-screen bg-slate-50" />}>
      <LoginContent />
    </Suspense>
  );
}
