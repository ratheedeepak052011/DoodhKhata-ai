import React, { useEffect, useState } from "react";
import {
  Check,
  Code2,
  Download,
  LogOut,
  Pencil,
  Phone,
  RotateCcw,
  ShieldCheck,
  Trash2,
  User,
  UserCheck,
  UserPlus,
  Users,
  X,
} from "lucide-react";
import {
  AdminProfile,
  AuditLogEntry,
  Customer,
  DailyEntry,
  PaymentRecord,
  StaffAccount,
} from "../types/ledger";
import { Language, STRINGS } from "../utils/i18n";

interface AdminAccountScreenProps {
  adminToken: string | null;
  adminId: string;
  adminProfile: AdminProfile;
  onAuthSuccess: (
    token: string,
    profile: AdminProfile,
    adminId: string,
    staff: StaffAccount[],
    auditLogs: AuditLogEntry[]
  ) => void;
  onProfileUpdate: (profile: AdminProfile) => void;
  onAdminIdUpdate: (adminId: string) => void;
  onLogout: () => void;
  customers: Customer[];
  entries: DailyEntry[];
  payments: PaymentRecord[];
  onBulkUpdateRate: (deltaOrFixed: { type: "delta" | "fixed"; value: number }) => void;
  onRestoreCustomer: (customerId: string) => void;
  onDeleteCustomer: (customerId: string) => void;
  onResetDemoData: () => void;
  onOpenFlutterCode: () => void;
  lang?: Language;
}

export const AdminAccountScreen: React.FC<AdminAccountScreenProps> = ({
  adminToken,
  adminId: activeAdminId,
  adminProfile,
  onAuthSuccess,
  onProfileUpdate,
  onAdminIdUpdate,
  onLogout,
  customers,
  entries,
  payments,
  onBulkUpdateRate,
  onRestoreCustomer,
  onDeleteCustomer,
  onResetDemoData,
  onOpenFlutterCode,
  lang = "en",
}) => {
  const t = STRINGS[lang];
  const [authMode, setAuthMode] = useState<"loading" | "unclaimed" | "claimed" | "env">(
    "loading"
  );
  const [statusAdminName, setStatusAdminName] = useState(adminProfile.adminName);

  // Claim / Login form state (Admin ID + Phone Number, no password)
  const [claimName, setClaimName] = useState(adminProfile.adminName);
  const [loginAdminId, setLoginAdminId] = useState(activeAdminId || "admin");
  const [loginPhone, setLoginPhone] = useState("");
  const [authError, setAuthError] = useState<string | null>(null);
  const [authSubmitting, setAuthSubmitting] = useState(false);

  // Authenticated Admin dashboard state
  const [staff, setStaff] = useState<StaffAccount[]>([]);
  const [auditLogs, setAuditLogs] = useState<AuditLogEntry[]>([]);
  const [editProfile, setEditProfile] = useState<AdminProfile>(adminProfile);
  const [editAdminId, setEditAdminId] = useState(activeAdminId);
  const [profileSavedMsg, setProfileSavedMsg] = useState<string | null>(null);

  const [newStaffName, setNewStaffName] = useState("");
  const [newStaffPhone, setNewStaffPhone] = useState("");
  const [newStaffRoute, setNewStaffRoute] = useState("");

  const [editingStaffId, setEditingStaffId] = useState<string | null>(null);
  const [editStaffName, setEditStaffName] = useState("");
  const [editStaffPhone, setEditStaffPhone] = useState("");
  const [editStaffRoute, setEditStaffRoute] = useState("");

  const [bulkDelta, setBulkDelta] = useState("2");
  const [govMsg, setGovMsg] = useState<string | null>(null);

  useEffect(() => {
    let active = true;
    fetch("/api/admin/status")
      .then((r) => r.json())
      .then((data) => {
        if (!active) return;
        setAuthMode(data.mode || "unclaimed");
        if (data.adminName) setStatusAdminName(data.adminName);
      })
      .catch(() => {
        if (active) setAuthMode("unclaimed");
      });
    return () => {
      active = false;
    };
  }, [adminToken]);

  useEffect(() => {
    if (!adminToken) return;
    let active = true;
    fetch("/api/admin/state", {
      headers: { Authorization: `Bearer ${adminToken}` },
    })
      .then(async (r) => {
        if (r.status === 401) {
          onLogout();
          return null;
        }
        return r.json();
      })
      .then((data) => {
        if (!active || !data) return;
        if (data.profile) {
          setEditProfile(data.profile);
          onProfileUpdate(data.profile);
        }
        if (typeof data.adminId === "string" && data.adminId) {
          onAdminIdUpdate(data.adminId);
          setEditAdminId(data.adminId);
        }
        if (Array.isArray(data.staff)) setStaff(data.staff);
        if (Array.isArray(data.auditLogs)) setAuditLogs(data.auditLogs);
      })
      .catch(() => {});
    return () => {
      active = false;
    };
  }, [adminToken, onLogout, onProfileUpdate, onAdminIdUpdate]);

  const recordAuditOnServer = async (action: string, detail: string) => {
    if (!adminToken) return;
    try {
      const res = await fetch("/api/admin/audit", {
        method: "POST",
        headers: {
          "Content-Type": "application/json",
          Authorization: `Bearer ${adminToken}`,
        },
        body: JSON.stringify({ action, detail }),
      });
      if (res.ok) {
        const data = await res.json();
        if (Array.isArray(data.auditLogs)) setAuditLogs(data.auditLogs);
      }
    } catch {
      // Ignore network audit failure
    }
  };

  const handleClaimAdmin = async (e: React.FormEvent) => {
    e.preventDefault();
    setAuthError(null);
    if (loginAdminId.trim().length < 3) {
      setAuthError("Admin ID must be at least 3 characters.");
      return;
    }
    if (loginPhone.replace(/\D/g, "").length < 6) {
      setAuthError("Please enter a valid Phone Number (at least 6 digits).");
      return;
    }

    setAuthSubmitting(true);
    try {
      const res = await fetch("/api/admin/claim", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          adminName: claimName,
          adminId: loginAdminId.trim(),
          phone: loginPhone.trim(),
        }),
      });
      const data = await res.json();
      if (!res.ok) throw new Error(data.error || "Could not create Admin account.");

      setAuthMode("claimed");
      onAuthSuccess(
        data.token,
        data.profile,
        data.adminId ?? loginAdminId.trim().toLowerCase(),
        data.staff ?? [],
        data.auditLogs ?? []
      );
    } catch (err) {
      setAuthError(err instanceof Error ? err.message : "Failed to setup Admin account.");
    } finally {
      setAuthSubmitting(false);
    }
  };

  const handleLoginAdmin = async (e: React.FormEvent) => {
    e.preventDefault();
    setAuthError(null);
    setAuthSubmitting(true);
    try {
      const res = await fetch("/api/admin/login", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          adminId: loginAdminId.trim(),
          phone: loginPhone.trim(),
        }),
      });
      const data = await res.json();
      if (!res.ok) throw new Error(data.error || "Sign-in failed.");

      onAuthSuccess(
        data.token,
        data.profile,
        data.adminId ?? loginAdminId.trim().toLowerCase(),
        data.staff ?? [],
        data.auditLogs ?? []
      );
    } catch (err) {
      setAuthError(err instanceof Error ? err.message : "Sign-in failed.");
    } finally {
      setAuthSubmitting(false);
    }
  };

  const handleSaveProfile = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!adminToken) return;
    setProfileSavedMsg(null);
    const res = await fetch("/api/admin/profile", {
      method: "POST",
      headers: {
        "Content-Type": "application/json",
        Authorization: `Bearer ${adminToken}`,
      },
      body: JSON.stringify({
        adminName: editProfile.adminName,
        phone: editProfile.phone,
        adminId: editAdminId.trim(),
      }),
    });
    if (res.ok) {
      const data = await res.json();
      onProfileUpdate(data.profile);
      if (data.adminId) onAdminIdUpdate(data.adminId);
      if (Array.isArray(data.auditLogs)) setAuditLogs(data.auditLogs);
      setProfileSavedMsg(
        lang === "hi"
          ? "एडमिन विवरण सेव हो गया।"
          : "Admin details updated."
      );
      setTimeout(() => setProfileSavedMsg(null), 3000);
    }
  };

  const handleAddStaff = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!adminToken || !newStaffName.trim() || !newStaffPhone.trim()) return;
    const res = await fetch("/api/admin/staff", {
      method: "POST",
      headers: {
        "Content-Type": "application/json",
        Authorization: `Bearer ${adminToken}`,
      },
      body: JSON.stringify({
        action: "add",
        name: newStaffName,
        phone: newStaffPhone,
        routeName: newStaffRoute,
      }),
    });
    if (res.ok) {
      const data = await res.json();
      setStaff(data.staff ?? []);
      setAuditLogs(data.auditLogs ?? []);
      setNewStaffName("");
      setNewStaffPhone("");
      setNewStaffRoute("");
    }
  };

  const handleToggleStaff = async (staffId: string) => {
    if (!adminToken) return;
    const res = await fetch("/api/admin/staff", {
      method: "POST",
      headers: {
        "Content-Type": "application/json",
        Authorization: `Bearer ${adminToken}`,
      },
      body: JSON.stringify({ action: "toggle", staffId }),
    });
    if (res.ok) {
      const data = await res.json();
      setStaff(data.staff ?? []);
      setAuditLogs(data.auditLogs ?? []);
    }
  };

  const startEditingStaff = (member: StaffAccount) => {
    setEditingStaffId(member.id);
    setEditStaffName(member.name);
    setEditStaffPhone(member.phone);
    setEditStaffRoute(member.routeName);
  };

  const handleSaveStaffEdit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!adminToken || !editingStaffId || !editStaffName.trim() || !editStaffPhone.trim()) {
      return;
    }
    const res = await fetch("/api/admin/staff", {
      method: "POST",
      headers: {
        "Content-Type": "application/json",
        Authorization: `Bearer ${adminToken}`,
      },
      body: JSON.stringify({
        action: "edit",
        staffId: editingStaffId,
        name: editStaffName.trim(),
        phone: editStaffPhone.trim(),
        routeName: editStaffRoute.trim(),
      }),
    });
    if (res.ok) {
      const data = await res.json();
      setStaff(data.staff ?? []);
      setAuditLogs(data.auditLogs ?? []);
      setEditingStaffId(null);
    }
  };

  const handleDeleteStaff = async (staffId: string) => {
    if (!adminToken) return;
    const res = await fetch("/api/admin/staff", {
      method: "POST",
      headers: {
        "Content-Type": "application/json",
        Authorization: `Bearer ${adminToken}`,
      },
      body: JSON.stringify({ action: "delete", staffId }),
    });
    if (res.ok) {
      const data = await res.json();
      setStaff(data.staff ?? []);
      setAuditLogs(data.auditLogs ?? []);
      if (editingStaffId === staffId) setEditingStaffId(null);
    }
  };

  const handleExportBackup = () => {
    const payload = {
      exportedAt: new Date().toISOString(),
      adminProfile: editProfile,
      customers,
      entries,
      payments,
    };
    const blob = new Blob([JSON.stringify(payload, null, 2)], {
      type: "application/json",
    });
    const url = URL.createObjectURL(blob);
    const a = document.createElement("a");
    a.href = url;
    a.download = `doodhkhata_backup_${new Date().toISOString().slice(0, 10)}.json`;
    a.click();
    URL.revokeObjectURL(url);
    recordAuditOnServer("Ledger Backup Exported", `${customers.length} customers exported`);
    setGovMsg("JSON backup downloaded.");
  };

  // Unauthenticated View (Admin ID + Phone Number, no password)
  if (!adminToken) {
    return (
      <div className="max-w-lg mx-auto py-4">
        <section className="bg-white border border-slate-200 rounded-2xl p-6 md:p-8 space-y-6">
          <div className="flex items-start gap-3.5">
            <div className="w-12 h-12 rounded-xl bg-slate-900 text-white flex items-center justify-center shrink-0">
              <ShieldCheck className="w-6 h-6" />
            </div>
            <div className="space-y-1">
              <h1 className="text-2xl font-bold text-slate-900">
                {authMode === "unclaimed" ? t.setupAdminTitle : t.signInTitle}
              </h1>
              <p className="text-sm text-slate-600">
                {authMode === "unclaimed"
                  ? t.setupAdminDesc
                  : `${t.signInDesc} (${statusAdminName})`}
              </p>
            </div>
          </div>

          {authMode === "loading" ? (
            <p className="text-sm text-slate-500">Checking Admin account status...</p>
          ) : authMode === "unclaimed" ? (
            <form onSubmit={handleClaimAdmin} className="space-y-4">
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
                <input
                  type="text"
                  required
                  minLength={3}
                  value={loginAdminId}
                  onChange={(e) => setLoginAdminId(e.target.value)}
                  placeholder={t.adminIdPlaceholder}
                  className="w-full min-h-[44px] px-3.5 py-2 border border-slate-300 rounded-xl text-sm font-mono"
                />
              </div>

              <div>
                <label className="block text-xs font-semibold text-slate-700 mb-1">
                  {t.adminPhoneLabel}
                </label>
                <input
                  type="tel"
                  required
                  value={loginPhone}
                  onChange={(e) => setLoginPhone(e.target.value)}
                  placeholder={t.adminPhonePlaceholder}
                  className="w-full min-h-[44px] px-3.5 py-2 border border-slate-300 rounded-xl text-sm font-mono"
                />
              </div>

              {authError && (
                <p className="text-sm text-red-700 bg-red-50 border border-red-200 rounded-xl p-3">
                  {authError}
                </p>
              )}

              <button
                type="submit"
                disabled={authSubmitting}
                className="w-full min-h-[48px] px-5 py-3 rounded-xl bg-blue-700 hover:bg-blue-600 text-white font-bold text-base cursor-pointer"
              >
                {authSubmitting ? "Setting up..." : t.claimSubmit}
              </button>
            </form>
          ) : (
            <form onSubmit={handleLoginAdmin} className="space-y-4">
              <div>
                <label className="block text-xs font-semibold text-slate-700 mb-1.5">
                  {t.adminIdLabel}
                </label>
                <div className="relative">
                  <User className="w-4 h-4 text-slate-400 absolute left-3.5 top-1/2 -translate-y-1/2" />
                  <input
                    type="text"
                    required
                    value={loginAdminId}
                    onChange={(e) => setLoginAdminId(e.target.value)}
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
                    value={loginPhone}
                    onChange={(e) => setLoginPhone(e.target.value)}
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
                disabled={authSubmitting}
                className="w-full min-h-[48px] px-5 py-3 rounded-xl bg-slate-900 hover:bg-slate-800 text-white font-bold text-base cursor-pointer"
              >
                {authSubmitting ? "Verifying..." : t.loginSubmit}
              </button>
            </form>
          )}
        </section>
      </div>
    );
  }

  const closedOrPausedCustomers = customers.filter(
    (c) => c.status === "closed" || c.status === "paused"
  );

  // Authenticated Admin Account Dashboard
  return (
    <div className="space-y-6">
      {/* Top Admin Header */}
      <section className="rounded-2xl bg-slate-900 text-white p-6 flex flex-col md:flex-row md:items-center justify-between gap-4">
        <div className="space-y-1">
          <p className="text-xs font-semibold text-slate-300">
            {t.adminAccountHeading} · ID: {activeAdminId}
          </p>
          <h1 className="text-2xl md:text-3xl font-bold">
            {editProfile.adminName}
          </h1>
          <p className="text-sm text-slate-300 font-mono">
            {t.adminPhoneLabel}: {editProfile.phone}
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-3 shrink-0">
          <button
            type="button"
            onClick={onOpenFlutterCode}
            className="min-h-[44px] px-4 py-2 rounded-xl bg-slate-800 hover:bg-slate-700 text-white text-sm font-semibold flex items-center gap-2 cursor-pointer"
          >
            <Code2 className="w-4 h-4" />
            <span>{t.flutterBundleBtn}</span>
          </button>
          <button
            type="button"
            onClick={onLogout}
            className="min-h-[44px] px-4 py-2 rounded-xl bg-red-700 hover:bg-red-600 text-white text-sm font-bold flex items-center gap-2 cursor-pointer"
          >
            <LogOut className="w-4 h-4" />
            <span>{t.signOut}</span>
          </button>
        </div>
      </section>

      <div className="grid grid-cols-1 lg:grid-cols-12 gap-6 items-start">
        {/* Left Column: Admin Details (Only Name, Phone No. & Admin ID) + Bulk Rate Governance */}
        <div className="lg:col-span-6 space-y-6">
          <section className="bg-white border border-slate-200 rounded-2xl p-6 space-y-4">
            <h2 className="text-lg font-bold text-slate-900">
              {t.adminDetailsHeading}
            </h2>
            <form onSubmit={handleSaveProfile} className="space-y-4">
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                <div>
                  <label className="block text-xs font-semibold text-slate-700 mb-1">
                    {t.adminNameLabel}
                  </label>
                  <input
                    type="text"
                    required
                    value={editProfile.adminName}
                    onChange={(e) =>
                      setEditProfile((p) => ({ ...p, adminName: e.target.value }))
                    }
                    className="w-full min-h-[44px] px-3.5 py-2 border border-slate-300 rounded-xl text-sm"
                  />
                </div>
                <div>
                  <label className="block text-xs font-semibold text-slate-700 mb-1">
                    {t.adminPhoneLabel}
                  </label>
                  <input
                    type="tel"
                    required
                    value={editProfile.phone}
                    onChange={(e) =>
                      setEditProfile((p) => ({ ...p, phone: e.target.value }))
                    }
                    className="w-full min-h-[44px] px-3.5 py-2 border border-slate-300 rounded-xl text-sm font-mono"
                  />
                </div>
              </div>

              {authMode !== "env" && (
                <div>
                  <label className="block text-xs font-semibold text-slate-700 mb-1">
                    {t.adminIdLabel}
                  </label>
                  <input
                    type="text"
                    required
                    minLength={3}
                    value={editAdminId}
                    onChange={(e) => setEditAdminId(e.target.value)}
                    className="w-full min-h-[44px] px-3.5 py-2 border border-slate-300 rounded-xl text-sm font-mono"
                  />
                </div>
              )}

              {profileSavedMsg && (
                <p className="text-xs font-semibold text-emerald-700">
                  {profileSavedMsg}
                </p>
              )}

              <button
                type="submit"
                className="min-h-[44px] px-5 py-2 rounded-xl bg-blue-700 hover:bg-blue-600 text-white text-sm font-bold cursor-pointer"
              >
                {t.saveAdminBtn}
              </button>
            </form>
          </section>

          {/* Bulk Rate & Backup Tools */}
          <section className="bg-white border border-slate-200 rounded-2xl p-6 space-y-4">
            <h2 className="text-lg font-bold text-slate-900">
              {lang === "hi"
                ? "सभी ग्राहकों का रेट बदलें और डेटा बैकअप"
                : "Bulk Rate Update & Data Backup"}
            </h2>
            <p className="text-sm text-slate-600">
              {lang === "hi"
                ? "सभी चालू ग्राहकों का प्रति लीटर दूध का रेट एक साथ बदलें या बैकअप डाउनलोड करें।"
                : "Adjust milk price per liter across all active customers at once or export an offline backup."}
            </p>

            <div className="flex flex-wrap items-center gap-3">
              <input
                type="number"
                value={bulkDelta}
                onChange={(e) => setBulkDelta(e.target.value)}
                className="w-24 min-h-[44px] px-3 py-2 border border-slate-300 rounded-xl font-mono text-sm font-bold"
              />
              <button
                type="button"
                onClick={() => {
                  const val = parseFloat(bulkDelta) || 0;
                  if (!val) return;
                  onBulkUpdateRate({ type: "delta", value: val });
                  recordAuditOnServer(
                    "Bulk Rate Adjusted",
                    `Changed active customer rates by ${val > 0 ? `+₹${val}` : `₹${val}`}/L`
                  );
                  setGovMsg(
                    lang === "hi"
                      ? `सभी चालू ग्राहकों का रेट ${val > 0 ? `+₹${val}` : `₹${val}`}/लीटर अपडेट हुआ।`
                      : `Updated active rates by ${val > 0 ? `+₹${val}` : `₹${val}`}/L.`
                  );
                }}
                className="min-h-[44px] px-4 py-2 rounded-xl bg-slate-900 hover:bg-slate-800 text-white text-sm font-bold cursor-pointer"
              >
                {lang === "hi"
                  ? "सभी चालू ग्राहकों पर ₹/L लागू करें"
                  : "Apply ₹/L Change to All Active"}
              </button>
            </div>

            <div className="flex flex-wrap gap-3 pt-3 border-t border-slate-100">
              <button
                type="button"
                onClick={handleExportBackup}
                className="min-h-[44px] px-4 py-2 rounded-xl border border-slate-300 hover:bg-slate-50 text-slate-900 text-sm font-semibold flex items-center gap-2 cursor-pointer"
              >
                <Download className="w-4 h-4" />
                <span>
                  {lang === "hi"
                    ? "खाता बैकअप डाउनलोड करें (JSON)"
                    : "Export Ledger Backup (JSON)"}
                </span>
              </button>

              <button
                type="button"
                onClick={() => {
                  onResetDemoData();
                  recordAuditOnServer("Ledger Cleared", "Cleared all customers, entries, and payments.");
                  setGovMsg(
                    lang === "hi"
                      ? "सभी ग्राहक और खाता डेटा साफ़ कर दिया गया।"
                      : "All customers and ledger data cleared."
                  );
                }}
                className="min-h-[44px] px-4 py-2 rounded-xl border border-red-200 bg-red-50 hover:bg-red-100 text-red-800 text-sm font-semibold flex items-center gap-2 cursor-pointer"
              >
                <RotateCcw className="w-4 h-4" />
                <span>
                  {lang === "hi" ? "सभी ग्राहक व डेटा साफ़ करें" : "Clear All Ledger Data"}
                </span>
              </button>
            </div>

            {govMsg && (
              <p className="text-xs font-semibold text-emerald-700">{govMsg}</p>
            )}
          </section>
        </div>

        {/* Right Column: Dudhiya Staff Accounts + Closed/Paused Customers */}
        <div className="lg:col-span-6 space-y-6">
          <section className="bg-white border border-slate-200 rounded-2xl p-6 space-y-4">
            <div className="flex items-center justify-between">
              <h2 className="text-lg font-bold text-slate-900 flex items-center gap-2">
                <Users className="w-5 h-5 text-slate-700" />
                <span>Dudhiya / Delivery Staff Accounts</span>
              </h2>
              <span className="text-xs font-mono text-slate-500">
                {staff.filter((s) => s.active).length} active
              </span>
            </div>

            <form
              onSubmit={handleAddStaff}
              className="grid grid-cols-1 sm:grid-cols-3 gap-2.5"
            >
              <input
                type="text"
                required
                value={newStaffName}
                onChange={(e) => setNewStaffName(e.target.value)}
                placeholder="Staff Name"
                className="min-h-[44px] px-3 py-2 border border-slate-300 rounded-xl text-sm"
              />
              <input
                type="tel"
                required
                value={newStaffPhone}
                onChange={(e) => setNewStaffPhone(e.target.value)}
                placeholder="Phone"
                className="min-h-[44px] px-3 py-2 border border-slate-300 rounded-xl text-sm font-mono"
              />
              <div className="flex gap-2">
                <input
                  type="text"
                  value={newStaffRoute}
                  onChange={(e) => setNewStaffRoute(e.target.value)}
                  placeholder="Route"
                  className="flex-1 min-w-0 min-h-[44px] px-3 py-2 border border-slate-300 rounded-xl text-sm"
                />
                <button
                  type="submit"
                  aria-label="Add staff account"
                  className="min-h-[44px] px-3.5 rounded-xl bg-blue-700 hover:bg-blue-600 text-white font-bold flex items-center justify-center shrink-0 cursor-pointer"
                >
                  <UserPlus className="w-4 h-4" />
                </button>
              </div>
            </form>

            <div className="divide-y divide-slate-100">
              {staff.length === 0 ? (
                <p className="py-3 text-sm text-slate-500">
                  {lang === "hi"
                    ? "अभी कोई डिलीवरी स्टाफ नहीं जोड़ा गया है।"
                    : "Abhi koi delivery staff nahi joda gaya hai."}
                </p>
              ) : (
                staff.map((s) =>
                  editingStaffId === s.id ? (
                    <form
                      key={s.id}
                      onSubmit={handleSaveStaffEdit}
                      className="py-3 grid grid-cols-1 sm:grid-cols-[1fr_1fr_1fr_auto] gap-2 items-center"
                    >
                      <input
                        type="text"
                        required
                        value={editStaffName}
                        onChange={(e) => setEditStaffName(e.target.value)}
                        placeholder={lang === "hi" ? "नाम" : "Staff Name"}
                        className="min-h-[40px] px-3 py-1.5 border border-slate-300 rounded-lg text-sm"
                      />
                      <input
                        type="tel"
                        required
                        value={editStaffPhone}
                        onChange={(e) => setEditStaffPhone(e.target.value)}
                        placeholder={lang === "hi" ? "फोन" : "Phone"}
                        className="min-h-[40px] px-3 py-1.5 border border-slate-300 rounded-lg text-sm font-mono"
                      />
                      <input
                        type="text"
                        value={editStaffRoute}
                        onChange={(e) => setEditStaffRoute(e.target.value)}
                        placeholder={lang === "hi" ? "रूट" : "Route"}
                        className="min-h-[40px] px-3 py-1.5 border border-slate-300 rounded-lg text-sm"
                      />
                      <div className="flex items-center gap-1.5 justify-end">
                        <button
                          type="submit"
                          aria-label={`Save ${s.name}`}
                          className="min-h-[40px] min-w-[40px] px-2.5 rounded-lg bg-emerald-700 hover:bg-emerald-600 text-white flex items-center justify-center cursor-pointer"
                        >
                          <Check className="w-4 h-4" />
                        </button>
                        <button
                          type="button"
                          onClick={() => setEditingStaffId(null)}
                          aria-label="Cancel staff edit"
                          className="min-h-[40px] min-w-[40px] px-2.5 rounded-lg border border-slate-300 hover:bg-slate-100 text-slate-700 flex items-center justify-center cursor-pointer"
                        >
                          <X className="w-4 h-4" />
                        </button>
                      </div>
                    </form>
                  ) : (
                    <div
                      key={s.id}
                      className="py-3 flex items-center justify-between gap-3"
                    >
                      <div className="min-w-0">
                        <p className="text-sm font-bold text-slate-900 truncate">
                          {s.name}
                        </p>
                        <p className="text-xs text-slate-600 font-mono truncate">
                          {s.phone} · {s.routeName}
                        </p>
                      </div>
                      <div className="flex items-center gap-1.5 shrink-0">
                        <button
                          type="button"
                          onClick={() => handleToggleStaff(s.id)}
                          className={`min-h-[36px] px-3 py-1.5 rounded-lg text-xs font-bold cursor-pointer ${
                            s.active
                              ? "bg-emerald-100 text-emerald-800 hover:bg-emerald-200"
                              : "bg-slate-100 text-slate-600 hover:bg-slate-200"
                          }`}
                        >
                          {s.active ? "Active" : "Disabled"}
                        </button>
                        <button
                          type="button"
                          onClick={() => startEditingStaff(s)}
                          aria-label={`Edit ${s.name}`}
                          className="min-h-[36px] min-w-[36px] px-2 py-1.5 rounded-lg border border-slate-200 hover:bg-slate-50 text-slate-700 flex items-center justify-center cursor-pointer"
                        >
                          <Pencil className="w-4 h-4" />
                        </button>
                        <button
                          type="button"
                          onClick={() => handleDeleteStaff(s.id)}
                          aria-label={`Delete ${s.name}`}
                          className="min-h-[36px] min-w-[36px] px-2 py-1.5 rounded-lg bg-red-50 hover:bg-red-100 text-red-700 flex items-center justify-center cursor-pointer"
                        >
                          <Trash2 className="w-4 h-4" />
                        </button>
                      </div>
                    </div>
                  )
                )
              )}
            </div>
          </section>

          {/* Closed & Paused Customer Governance */}
          <section className="bg-white border border-slate-200 rounded-2xl p-6 space-y-4">
            <h2 className="text-lg font-bold text-slate-900">
              Paused & Closed Customers ({closedOrPausedCustomers.length})
            </h2>
            {closedOrPausedCustomers.length === 0 ? (
              <p className="text-sm text-slate-500">
                Abhi koi bhi grahak Chutti (Paused) ya Closed (Band) nahi hai.
              </p>
            ) : (
              <div className="divide-y divide-slate-100">
                {closedOrPausedCustomers.map((c) => (
                  <div
                    key={c.id}
                    className="py-3 flex items-center justify-between gap-3"
                  >
                    <div>
                      <p className="text-sm font-bold text-slate-900">{c.name}</p>
                      <p className="text-xs text-slate-600 font-mono">
                        {c.status === "paused"
                          ? "Chutti (Paused)"
                          : `Closed (${c.closedAtDate ?? ""})`}
                      </p>
                    </div>
                    <div className="flex items-center gap-2">
                      <button
                        type="button"
                        onClick={() => {
                          onRestoreCustomer(c.id);
                          recordAuditOnServer("Customer Restored", `${c.name} marked Active`);
                        }}
                        className="min-h-[36px] px-3 py-1.5 rounded-lg bg-emerald-50 hover:bg-emerald-100 text-emerald-800 text-xs font-bold flex items-center gap-1 cursor-pointer"
                      >
                        <UserCheck className="w-3.5 h-3.5" />
                        <span>Activate</span>
                      </button>
                      <button
                        type="button"
                        onClick={() => {
                          onDeleteCustomer(c.id);
                          recordAuditOnServer("Customer Removed", `${c.name} deleted from ledger`);
                        }}
                        aria-label={`Delete ${c.name}`}
                        className="min-h-[36px] min-w-[36px] px-2.5 py-1.5 rounded-lg bg-red-50 hover:bg-red-100 text-red-700 flex items-center justify-center cursor-pointer"
                      >
                        <Trash2 className="w-4 h-4" />
                      </button>
                    </div>
                  </div>
                ))}
              </div>
            )}
          </section>
        </div>
      </div>

      {/* Admin Audit Log */}
      <section className="bg-white border border-slate-200 rounded-2xl p-6 space-y-3">
        <h2 className="text-lg font-bold text-slate-900">
          Admin Activity & Audit Log
        </h2>
        <div className="divide-y divide-slate-100 max-h-64 overflow-y-auto">
          {auditLogs.map((log) => (
            <div
              key={log.id}
              className="py-2.5 flex flex-col sm:flex-row sm:items-center justify-between gap-1 text-sm"
            >
              <div>
                <span className="font-bold text-slate-900 mr-2">
                  {log.action}
                </span>
                <span className="text-slate-600">{log.detail}</span>
              </div>
              <span className="text-xs font-mono text-slate-500 shrink-0">
                {log.actor} · {new Date(log.timestamp).toLocaleTimeString("en-IN", { hour: "2-digit", minute: "2-digit" })}
              </span>
            </div>
          ))}
        </div>
      </section>
    </div>
  );
};
