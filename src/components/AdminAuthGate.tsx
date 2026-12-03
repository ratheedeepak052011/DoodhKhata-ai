import React, { useEffect, useState } from "react";
import { Phone, ShieldCheck, User } from "lucide-react";
import { AdminProfile, AuditLogEntry, StaffAccount } from "../types/ledger";
import { Language, STRINGS } from "../utils/i18n";
import { PWAInstallButton } from "./PWAInstallButton";

interface AdminAuthGateProps {
  lang: Language;
  onChangeLang: (lang: Language) => void;
  defaultProfile: AdminProfile;
  onAuthSuccess: (
    token: string,
    profile: AdminProfile,
    adminId: string,
    staff: StaffAccount[],
    auditLogs: AuditLogEntry[]
  ) => void;
}

export const AdminAuthGate: React.FC<AdminAuthGateProps> = ({
  lang,
  onChangeLang,
  defaultProfile,
  onAuthSuccess,
}) => {
  const t = STRINGS[lang];
  const [authMode, setAuthMode] = useState<
    "loading" | "unclaimed" | "claimed" | "env"
  >("loading");
  const [statusAdminName, setStatusAdminName] = useState(
    defaultProfile.adminName
  );

  const [claimName, setClaimName] = useState(defaultProfile.adminName);
  const [adminId, setAdminId] = useState("admin");
  const [phone, setPhone] = useState(defaultProfile.phone);
  const [authError, setAuthError] = useState<string | null>(null);
  const [submitting, setSubmitting] = useState(false);

  useEffect(() => {
    let active = true;
    fetch("/api/admin/status")
      .then((r) => r.json())
      .then((data) => {
        if (!active) return;
        setAuthMode(data.mode || "unclaimed");
        if (data.adminName) setStatusAdminName(data.adminName);
        if (data.mode !== "unclaimed") {
          setAdminId("");
          setPhone("");
        }
      })
      .catch(() => {
        if (active) {
          setAuthMode("claimed");
          setAuthError(
            lang === "hi"
              ? "सर्वर से संपर्क नहीं हो सका। साइन इन के लिए इंटरनेट जांचें।"
              : "Could not reach server. Please check connection to sign in."
          );
        }
      });
    return () => {
      active = false;
    };
  }, [lang]);

  const handleClaim = async (e: React.FormEvent) => {
    e.preventDefault();
    setAuthError(null);
    if (adminId.trim().length < 3) {
      setAuthError(
        lang === "hi"
          ? "एडमिन आईडी कम से कम 3 अक्षरों की होनी चाहिए।"
          : "Admin ID must be at least 3 characters."
      );
      return;
    }
    const digits = phone.replace(/\D/g, "");
    if (digits.length < 6) {
      setAuthError(
        lang === "hi"
          ? "कृपया सही फ़ोन नंबर (कम से कम 6 अंक) डालें।"
          : "Please enter a valid Phone Number (at least 6 digits)."
      );
      return;
    }

    setSubmitting(true);
    try {
      const res = await fetch("/api/admin/claim", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          adminName: claimName,
          adminId: adminId.trim(),
          phone: phone.trim(),
        }),
      });
      const data = await res.json();
      if (!res.ok) throw new Error(data.error || "Could not create Admin account.");

      onAuthSuccess(
        data.token,
        data.profile,
        data.adminId ?? adminId.trim().toLowerCase(),
        data.staff ?? [],
        data.auditLogs ?? []
      );
    } catch (err) {
      setAuthError(
        err instanceof Error ? err.message : "Failed to setup Admin account."
      );
    } finally {
      setSubmitting(false);
    }
  };

  const handleLogin = async (e: React.FormEvent) => {
    e.preventDefault();
    setAuthError(null);
    setSubmitting(true);
    try {
      const res = await fetch("/api/admin/login", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          adminId: adminId.trim(),
          phone: phone.trim(),
        }),
      });
      const data = await res.json();
      if (!res.ok) throw new Error(data.error || "Sign-in failed.");

      onAuthSuccess(
        data.token,
        data.profile,
        data.adminId ?? adminId.trim().toLowerCase(),
        data.staff ?? [],
        data.auditLogs ?? []
      );
    } catch (err) {
      setAuthError(err instanceof Error ? err.message : "Sign-in failed.");
    } finally {
      setSubmitting(false);
    }
  };

  return (
    <div className="min-h-screen bg-slate-50 flex flex-col">
      {/* Top Bar on Sign-In Gate */}
      <header className="bg-white border-b border-slate-200">
        <div className="max-w-5xl mx-auto px-4 md:px-6 h-16 flex items-center justify-between gap-4">
          <span className="text-xl font-bold tracking-tight text-slate-900 whitespace-nowrap">
            {t.brand}
          </span>

          <div className="flex items-center gap-3">
            {/* Hindi / English Toggle */}
            <div className="flex items-center p-1 bg-slate-100 rounded-xl border border-slate-200">
              <button
                type="button"
                onClick={() => onChangeLang("en")}
                className={`px-3 py-1.5 text-xs font-bold rounded-lg transition-colors cursor-pointer ${
                  lang === "en"
                    ? "bg-white text-slate-900 shadow-xs"
                    : "text-slate-600 hover:text-slate-900"
                }`}
              >
                English
              </button>
              <button
                type="button"
                onClick={() => onChangeLang("hi")}
                className={`px-3 py-1.5 text-xs font-bold rounded-lg transition-colors cursor-pointer ${
                  lang === "hi"
                    ? "bg-white text-slate-900 shadow-xs"
                    : "text-slate-600 hover:text-slate-900"
                }`}
              >
                हिन्दी
              </button>
            </div>

            <PWAInstallButton lang={lang} compact />
          </div>
        </div>
      </header>

      {/* Step 1 Sign-In Card */}
      <main className="flex-1 flex items-center justify-center p-4 md:p-6">
        <section className="w-full max-w-md bg-white border border-slate-200 rounded-2xl p-6 md:p-8 space-y-6">
          <div className="space-y-2">
            <p className="text-xs font-semibold text-blue-700">
              {t.firstStepTag}
            </p>
            <div className="flex items-center gap-3">
              <div className="w-11 h-11 rounded-xl bg-slate-900 text-white flex items-center justify-center shrink-0">
                <ShieldCheck className="w-5 h-5" />
              </div>
              <div>
                <h1 className="text-2xl font-bold text-slate-900">
                  {authMode === "unclaimed" ? t.setupAdminTitle : t.signInTitle}
                </h1>
              </div>
            </div>
            <p className="text-sm text-slate-600 leading-relaxed">
              {authMode === "unclaimed"
                ? t.setupAdminDesc
                : `${t.signInDesc} (${statusAdminName})`}
            </p>
          </div>

          {authMode === "loading" ? (
            <p className="text-sm text-slate-500 py-4">
              {lang === "hi" ? "जांच हो रही है..." : "Checking account status..."}
            </p>
          ) : authMode === "unclaimed" ? (
            <form onSubmit={handleClaim} className="space-y-4">
              <div>
                <label className="block text-xs font-semibold text-slate-700 mb-1">
                  {t.adminNameLabel}
                </label>
                <input
                  type="text"
                  required
                  value={claimName}
                  onChange={(e) => setClaimName(e.target.value)}
                  className="w-full min-h-[44px] px-3.5 py-2 border border-slate-300 rounded-xl text-sm"
                />
              </div>

              <div>
                <label className="block text-xs font-semibold text-slate-700 mb-1">
                  {t.adminIdLabel}
                </label>
                <div className="relative">
                  <User className="w-4 h-4 text-slate-400 absolute left-3.5 top-1/2 -translate-y-1/2" />
                  <input
                    type="text"
                    required
                    minLength={3}
                    autoComplete="username"
                    value={adminId}
                    onChange={(e) => setAdminId(e.target.value)}
                    placeholder={t.adminIdPlaceholder}
                    className="w-full min-h-[44px] pl-10 pr-3.5 py-2 border border-slate-300 rounded-xl text-sm font-mono"
                  />
                </div>
              </div>

              <div>
                <label className="block text-xs font-semibold text-slate-700 mb-1">
                  {t.adminPhoneLabel}
                </label>
                <div className="relative">
                  <Phone className="w-4 h-4 text-slate-400 absolute left-3.5 top-1/2 -translate-y-1/2" />
                  <input
                    type="tel"
                    required
                    autoComplete="tel"
                    value={phone}
                    onChange={(e) => setPhone(e.target.value)}
                    placeholder={t.adminPhonePlaceholder}
                    className="w-full min-h-[44px] pl-10 pr-3.5 py-2 border border-slate-300 rounded-xl text-sm font-mono"
                  />
                </div>
              </div>

              {authError && (
                <p className="text-sm text-red-700 bg-red-50 border border-red-200 rounded-xl p-3">
                  {authError}
                </p>
              )}

              <button
                type="submit"
                disabled={submitting}
                className="w-full min-h-[50px] px-5 py-3 rounded-xl bg-blue-700 hover:bg-blue-600 text-white font-bold text-base cursor-pointer"
              >
                {submitting ? "..." : t.claimSubmit}
              </button>
            </form>
          ) : (
            <form onSubmit={handleLogin} className="space-y-4">
              <div>
                <label className="block text-xs font-semibold text-slate-700 mb-1.5">
                  {t.adminIdLabel}
                </label>
                <div className="relative">
                  <User className="w-4 h-4 text-slate-400 absolute left-3.5 top-1/2 -translate-y-1/2" />
                  <input
                    type="text"
                    required
                    autoComplete="username"
                    value={adminId}
                    onChange={(e) => setAdminId(e.target.value)}
                    placeholder={t.adminIdPlaceholder}
                    className="w-full min-h-[48px] pl-10 pr-4 py-2 border border-slate-300 rounded-xl text-base font-mono"
                  />
                </div>
              </div>

              <div>
                <label className="block text-xs font-semibold text-slate-700 mb-1.5">
                  {t.adminPhoneLabel}
                </label>
                <div className="relative">
                  <Phone className="w-4 h-4 text-slate-400 absolute left-3.5 top-1/2 -translate-y-1/2" />
                  <input
                    type="tel"
                    required
                    autoComplete="tel"
                    value={phone}
                    onChange={(e) => setPhone(e.target.value)}
                    placeholder={t.adminPhonePlaceholder}
                    className="w-full min-h-[48px] pl-10 pr-4 py-2 border border-slate-300 rounded-xl text-base font-mono"
                  />
                </div>
              </div>

              {authError && (
                <p className="text-sm text-red-700 bg-red-50 border border-red-200 rounded-xl p-3">
                  {authError}
                </p>
              )}

              <button
                type="submit"
                disabled={submitting}
                className="w-full min-h-[50px] px-5 py-3 rounded-xl bg-slate-900 hover:bg-slate-800 text-white font-bold text-base cursor-pointer"
              >
                {submitting ? "..." : t.loginSubmit}
              </button>
            </form>
          )}
        </section>
      </main>
    </div>
  );
};
