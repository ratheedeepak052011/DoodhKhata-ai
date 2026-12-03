import { useCallback, useEffect, useState } from "react";
import {
  BarChart3,
  BookOpen,
  CalendarDays,
  Code2,
  FileSpreadsheet,
  LogOut,
  ShieldCheck,
  WifiOff,
} from "lucide-react";
import { AdminAccountScreen } from "./components/AdminAccountScreen";
import { AdminAuthGate } from "./components/AdminAuthGate";
import { AutoBillScreen } from "./components/AutoBillScreen";
import { CustomerCalendarScreen } from "./components/CustomerCalendarScreen";
import { DailyEntryScreen } from "./components/DailyEntryScreen";
import { EarningsInsightsScreen } from "./components/EarningsInsightsScreen";
import { FlutterCodeView } from "./components/FlutterCodeModal";
import { PWAInstallButton } from "./components/PWAInstallButton";
import {
  AdminProfile,
  AppScreen,
  Customer,
  DailyEntry,
  PaymentRecord,
} from "./types/ledger";
import {
  getActiveAdminSession,
  logoutLocalAdmin,
} from "./utils/adminLocalStore";
import {
  Language,
  STRINGS,
  loadSavedLanguage,
  saveLanguage,
} from "./utils/i18n";
import {
  formatDateISO,
  loadLedgerState,
  resetSeedData,
  saveLedgerState,
} from "./utils/ledgerStore";

export default function App() {
  const todayISO = formatDateISO(new Date());
  const [activeScreen, setActiveScreen] = useState<AppScreen>("daily");
  const [lang, setLang] = useState<Language>(() => loadSavedLanguage());
  const [isOnline, setIsOnline] = useState<boolean>(() =>
    typeof navigator !== "undefined" ? navigator.onLine : true
  );

  const [customers, setCustomers] = useState<Customer[]>(
    () => loadLedgerState().customers
  );
  const [entries, setEntries] = useState<DailyEntry[]>(
    () => loadLedgerState().entries
  );
  const [payments, setPayments] = useState<PaymentRecord[]>(
    () => loadLedgerState().payments
  );
  const [selectedCustomerId, setSelectedCustomerId] = useState<string>(
    () => loadLedgerState().customers[0]?.id ?? ""
  );

  // Admin session persisted locally in browser localStorage (no backend server required)
  const [initialAdminSession] = useState(() => getActiveAdminSession());
  const [adminToken, setAdminToken] = useState<string | null>(() =>
    initialAdminSession ? "local-admin-session" : null
  );
  const [adminId, setAdminId] = useState<string>(
    () => initialAdminSession?.adminId ?? "admin"
  );
  const [adminProfile, setAdminProfile] = useState<AdminProfile>(() =>
    initialAdminSession?.profile ?? {
      adminName: "Dairy Admin",
      phone: "9811001122",
    }
  );

  const t = STRINGS[lang];

  const handleChangeLang = (nextLang: Language) => {
    setLang(nextLang);
    saveLanguage(nextLang);
  };

  useEffect(() => {
    saveLedgerState(customers, entries, payments);
  }, [customers, entries, payments]);

  useEffect(() => {
    const onOnline = () => setIsOnline(true);
    const onOffline = () => setIsOnline(false);
    window.addEventListener("online", onOnline);
    window.addEventListener("offline", onOffline);
    return () => {
      window.removeEventListener("online", onOnline);
      window.removeEventListener("offline", onOffline);
    };
  }, []);

  const handleSaveEntry = (
    customerId: string,
    dateStr: string,
    morningQty: number,
    eveningQty: number
  ) => {
    const id = `${customerId}_${dateStr}`;
    const updatedAt = new Date().toISOString();

    setEntries((prev) => {
      const idx = prev.findIndex((e) => e.id === id);
      const nextItem: DailyEntry = {
        id,
        customerId,
        date: dateStr,
        morningQty,
        eveningQty,
        updatedAt,
        synced: false,
      };
      if (idx >= 0) {
        const copy = [...prev];
        copy[idx] = nextItem;
        return copy;
      }
      return [...prev, nextItem];
    });
  };

  const handleAddCustomer = (
    data: Omit<Customer, "id" | "createdAt" | "status">
  ) => {
    const newCust: Customer = {
      ...data,
      id: `cust_${Date.now()}`,
      status: "active",
      createdAt: todayISO,
    };
    setCustomers((prev) => [newCust, ...prev]);
    setSelectedCustomerId(newCust.id);
  };

  const handleUpdateCustomer = (
    customerId: string,
    updates: Partial<Omit<Customer, "id" | "createdAt">>
  ) => {
    setCustomers((prev) =>
      prev.map((c) => (c.id === customerId ? { ...c, ...updates } : c))
    );
  };

  const handleTogglePause = (customerId: string) => {
    setCustomers((prev) =>
      prev.map((c) => {
        if (c.id !== customerId) return c;
        const nextStatus = c.status === "paused" ? "active" : "paused";
        return { ...c, status: nextStatus };
      })
    );
    const target = customers.find((c) => c.id === customerId);
    if (target && target.status !== "paused") {
      handleSaveEntry(customerId, todayISO, 0, 0);
    }
  };

  const handleMidMonthStop = (customerId: string) => {
    setCustomers((prev) =>
      prev.map((c) =>
        c.id === customerId
          ? { ...c, status: "closed", closedAtDate: todayISO }
          : c
      )
    );
  };

  const handleReopenCustomer = (customerId: string) => {
    setCustomers((prev) =>
      prev.map((c) =>
        c.id === customerId
          ? { ...c, status: "active", closedAtDate: undefined }
          : c
      )
    );
  };

  const handleDeleteCustomer = (customerId: string) => {
    setCustomers((prev) => prev.filter((c) => c.id !== customerId));
    setEntries((prev) => prev.filter((e) => e.customerId !== customerId));
    setPayments((prev) => prev.filter((p) => p.customerId !== customerId));
  };

  const handleBulkUpdateRate = ({
    type,
    value,
  }: {
    type: "delta" | "fixed";
    value: number;
  }) => {
    setCustomers((prev) =>
      prev.map((c) => {
        if (c.status !== "active") return c;
        const nextRate =
          type === "delta" ? Math.max(1, c.ratePerLiter + value) : Math.max(1, value);
        return { ...c, ratePerLiter: nextRate };
      })
    );
  };

  const handleResetDemoData = () => {
    const fresh = resetSeedData();
    setCustomers(fresh.customers);
    setEntries(fresh.entries);
    setPayments(fresh.payments);
    setSelectedCustomerId(fresh.customers[0]?.id ?? "");
  };

  const handleRecordPayment = (
    customerId: string,
    amount: number,
    monthKey: string,
    note: string
  ) => {
    const newPayment: PaymentRecord = {
      id: `pay_${Date.now()}`,
      customerId,
      amount,
      date: todayISO,
      monthKey,
      note,
    };
    setPayments((prev) => [newPayment, ...prev]);
  };

  const handleAdminLogout = useCallback(() => {
    logoutLocalAdmin();
    setAdminToken(null);
    setActiveScreen("daily");
  }, []);

  // Step 1 Gate: Require Admin Sign-In before entering the app
  if (!adminToken) {
    return (
      <AdminAuthGate
        lang={lang}
        onChangeLang={handleChangeLang}
        defaultProfile={adminProfile}
        onAuthSuccess={(token, profile, signedInAdminId) => {
          setAdminToken(token);
          setAdminProfile(profile);
          setAdminId(signedInAdminId);
          setActiveScreen("daily");
        }}
      />
    );
  }

  const navItems: Array<{ id: AppScreen; label: string }> = [
    { id: "daily", label: t.navDaily },
    { id: "calendar", label: t.navCalendar },
    { id: "billing", label: t.navBilling },
    { id: "insights", label: t.navInsights },
  ];

  return (
    <div className="min-h-screen flex flex-col bg-slate-50 text-slate-900 pb-20 md:pb-8">
      {/* Top Bar Contract: Brand wordmark — 4 single-line nav links — 1 primary CTA (Sign Out) */}
      <header className="no-print sticky top-0 z-30 bg-white/95 backdrop-blur-md border-b border-slate-200">
        <div className="max-w-7xl mx-auto px-4 md:px-6 h-16 flex items-center justify-between gap-6">
          <button
            type="button"
            onClick={() => setActiveScreen("daily")}
            className="text-xl font-bold tracking-tight text-slate-900 whitespace-nowrap shrink-0 cursor-pointer"
          >
            {t.brand}
          </button>

          <nav className="hidden md:flex items-center gap-6 text-sm font-medium">
            {navItems.map((item) => (
              <button
                key={item.id}
                type="button"
                onClick={() => setActiveScreen(item.id)}
                className={`py-1 transition-colors whitespace-nowrap shrink-0 cursor-pointer border-b-2 ${
                  activeScreen === item.id
                    ? "border-blue-700 text-blue-700 font-semibold"
                    : "border-transparent text-slate-600 hover:text-slate-900"
                }`}
              >
                {item.label}
              </button>
            ))}
          </nav>

          <button
            type="button"
            onClick={handleAdminLogout}
            className="min-h-[40px] px-4 py-2 rounded-xl bg-red-700 hover:bg-red-600 text-white text-xs font-bold flex items-center gap-1.5 transition-colors whitespace-nowrap shrink-0 cursor-pointer"
          >
            <LogOut className="w-4 h-4" />
            <span>{t.signOut}</span>
          </button>
        </div>
      </header>

      {/* Workspace Toolbar: Admin shortcut, Flutter code, Offline indicator, Language Toggle, PWA Download */}
      <div className="no-print bg-slate-100/80 border-b border-slate-200">
        <div className="max-w-7xl mx-auto px-4 md:px-6 py-2 flex flex-wrap items-center justify-between gap-3">
          <div className="flex flex-wrap items-center gap-2">
            <button
              type="button"
              onClick={() => setActiveScreen("admin")}
              className={`min-h-[36px] px-3 py-1.5 rounded-lg text-xs font-bold flex items-center gap-1.5 cursor-pointer transition-colors ${
                activeScreen === "admin"
                  ? "bg-slate-900 text-white"
                  : "bg-white border border-slate-300 text-slate-800 hover:bg-slate-50"
              }`}
            >
              <ShieldCheck className="w-3.5 h-3.5 text-emerald-600" />
              <span>
                {t.navAdmin}: {adminProfile.adminName} · {adminProfile.phone}
              </span>
            </button>

            <button
              type="button"
              onClick={() => setActiveScreen("flutter-code")}
              className={`min-h-[36px] px-3 py-1.5 rounded-lg text-xs font-semibold flex items-center gap-1.5 cursor-pointer transition-colors ${
                activeScreen === "flutter-code"
                  ? "bg-blue-700 text-white"
                  : "bg-white border border-slate-300 text-slate-700 hover:bg-slate-50"
              }`}
            >
              <Code2 className="w-3.5 h-3.5" />
              <span>{t.flutterBundleBtn}</span>
            </button>

            {!isOnline && (
              <span className="min-h-[36px] px-3 py-1.5 rounded-lg bg-amber-100 border border-amber-300 text-amber-900 text-xs font-semibold flex items-center gap-1.5">
                <WifiOff className="w-3.5 h-3.5" />
                <span>{t.offlineNotice}</span>
              </span>
            )}
          </div>

          <div className="flex items-center gap-2">
            <div
              className="inline-flex rounded-lg border border-slate-300 bg-white p-0.5"
              role="group"
              aria-label="Language switch"
            >
              <button
                type="button"
                onClick={() => handleChangeLang("en")}
                className={`px-2.5 py-1 rounded-md text-xs font-bold transition-colors cursor-pointer ${
                  lang === "en"
                    ? "bg-slate-900 text-white"
                    : "text-slate-600 hover:text-slate-900"
                }`}
              >
                English
              </button>
              <button
                type="button"
                onClick={() => handleChangeLang("hi")}
                className={`px-2.5 py-1 rounded-md text-xs font-bold transition-colors cursor-pointer ${
                  lang === "hi"
                    ? "bg-slate-900 text-white"
                    : "text-slate-600 hover:text-slate-900"
                }`}
              >
                हिन्दी
              </button>
            </div>

            <PWAInstallButton lang={lang} compact />
          </div>
        </div>
      </div>

      {/* Main Content Container */}
      <main className="flex-1 w-full max-w-7xl mx-auto px-4 md:px-6 py-6 md:py-8">
        {activeScreen === "daily" && (
          <DailyEntryScreen
            todayISO={todayISO}
            customers={customers}
            entries={entries}
            onSaveEntry={(cid, m, e) => handleSaveEntry(cid, todayISO, m, e)}
            onAddCustomer={handleAddCustomer}
            onUpdateCustomer={handleUpdateCustomer}
            onDeleteCustomer={handleDeleteCustomer}
            onOpenCalendar={(cid) => {
              setSelectedCustomerId(cid);
              setActiveScreen("calendar");
            }}
            lang={lang}
          />
        )}

        {activeScreen === "calendar" && (
          <CustomerCalendarScreen
            todayISO={todayISO}
            customers={customers}
            entries={entries}
            payments={payments}
            selectedCustomerId={selectedCustomerId}
            onSelectCustomer={setSelectedCustomerId}
            onTogglePause={handleTogglePause}
            onMidMonthStop={handleMidMonthStop}
            onReopenCustomer={handleReopenCustomer}
            onUpdateCustomer={handleUpdateCustomer}
            onDeleteCustomer={handleDeleteCustomer}
            onGenerateBill={(cid) => {
              setSelectedCustomerId(cid);
              setActiveScreen("billing");
            }}
            onSaveDayEntry={handleSaveEntry}
            onGoToDaily={() => setActiveScreen("daily")}
            lang={lang}
          />
        )}

        {activeScreen === "billing" && (
          <AutoBillScreen
            todayISO={todayISO}
            customers={customers}
            entries={entries}
            payments={payments}
            selectedCustomerId={selectedCustomerId}
            adminName={adminProfile.adminName}
            adminPhone={adminProfile.phone}
            onSelectCustomer={setSelectedCustomerId}
            onRecordPayment={handleRecordPayment}
            onGoToDaily={() => setActiveScreen("daily")}
            lang={lang}
          />
        )}

        {activeScreen === "insights" && (
          <EarningsInsightsScreen
            todayISO={todayISO}
            customers={customers}
            entries={entries}
            payments={payments}
            onOpenBilling={(cid) => {
              setSelectedCustomerId(cid);
              setActiveScreen("billing");
            }}
            lang={lang}
          />
        )}

        {activeScreen === "admin" && (
          <AdminAccountScreen
            adminToken={adminToken}
            adminId={adminId}
            adminProfile={adminProfile}
            onAuthSuccess={(token, profile, signedInAdminId) => {
              setAdminToken(token);
              setAdminProfile(profile);
              setAdminId(signedInAdminId);
            }}
            onProfileUpdate={setAdminProfile}
            onAdminIdUpdate={setAdminId}
            onLogout={handleAdminLogout}
            customers={customers}
            entries={entries}
            payments={payments}
            onBulkUpdateRate={handleBulkUpdateRate}
            onRestoreCustomer={handleReopenCustomer}
            onDeleteCustomer={handleDeleteCustomer}
            onResetDemoData={handleResetDemoData}
            onOpenFlutterCode={() => setActiveScreen("flutter-code")}
            lang={lang}
          />
        )}

        {activeScreen === "flutter-code" && <FlutterCodeView />}
      </main>

      {/* Subtle Footer Link */}
      <footer className="no-print max-w-7xl mx-auto w-full px-4 md:px-6 pt-2 pb-4 flex flex-wrap items-center justify-between gap-4 text-xs text-slate-500">
        <span>
          {t.brand} · {adminProfile.adminName} ({adminProfile.phone})
        </span>
        <button
          type="button"
          onClick={() => setActiveScreen("flutter-code")}
          className="font-semibold text-slate-700 hover:text-blue-700 hover:underline cursor-pointer"
        >
          {t.flutterBundleBtn}
        </button>
      </footer>

      {/* Mobile Bottom Tab Bar (Thumb-Zone Navigation) */}
      <nav className="no-print md:hidden fixed bottom-0 left-0 right-0 z-40 bg-white/95 backdrop-blur-md border-t border-slate-200 grid grid-cols-4 h-16">
        <button
          type="button"
          onClick={() => setActiveScreen("daily")}
          className={`flex flex-col items-center justify-center gap-0.5 text-[10px] font-semibold cursor-pointer ${
            activeScreen === "daily" ? "text-blue-700" : "text-slate-600"
          }`}
        >
          <BookOpen className="w-5 h-5" />
          <span>{t.mobDaily}</span>
        </button>
        <button
          type="button"
          onClick={() => setActiveScreen("calendar")}
          className={`flex flex-col items-center justify-center gap-0.5 text-[10px] font-semibold cursor-pointer ${
            activeScreen === "calendar" ? "text-blue-700" : "text-slate-600"
          }`}
        >
          <CalendarDays className="w-5 h-5" />
          <span>{t.mobKhata}</span>
        </button>
        <button
          type="button"
          onClick={() => setActiveScreen("billing")}
          className={`flex flex-col items-center justify-center gap-0.5 text-[10px] font-semibold cursor-pointer ${
            activeScreen === "billing" ? "text-blue-700" : "text-slate-600"
          }`}
        >
          <FileSpreadsheet className="w-5 h-5" />
          <span>{t.mobBill}</span>
        </button>
        <button
          type="button"
          onClick={() => setActiveScreen("insights")}
          className={`flex flex-col items-center justify-center gap-0.5 text-[10px] font-semibold cursor-pointer ${
            activeScreen === "insights" ? "text-blue-700" : "text-slate-600"
          }`}
        >
          <BarChart3 className="w-5 h-5" />
          <span>{t.mobInsights}</span>
        </button>
      </nav>
    </div>
  );
}
