import React, { useMemo, useState } from "react";
import {
  AlertTriangle,
  ArrowDownLeft,
  ArrowUpRight,
  CalendarDays,
  Check,
  Pencil,
  Plus,
  Search,
  UserPlus,
  X,
} from "lucide-react";
import { Customer, DailyEntry, PartyDirection } from "../types/ledger";
import { Language, STRINGS } from "../utils/i18n";
import { formatDisplayDate } from "../utils/ledgerStore";
import { EditAccountModal } from "./EditAccountModal";

interface DailyEntryScreenProps {
  lang?: Language;
  todayISO: string;
  customers: Customer[];
  entries: DailyEntry[];
  onSaveEntry: (customerId: string, morningQty: number, eveningQty: number) => void;
  onAddCustomer: (customer: Omit<Customer, "id" | "createdAt" | "status">) => void;
  onUpdateCustomer: (
    customerId: string,
    updates: Partial<Omit<Customer, "id" | "createdAt">>
  ) => void;
  onDeleteCustomer: (customerId: string) => void;
  onOpenCalendar: (customerId: string) => void;
}

interface DraftValues {
  morning: string;
  evening: string;
}

interface MistakeAlertState {
  customer: Customer;
  morningQty: number;
  eveningQty: number;
  enteredTotal: number;
  usualTotal: number;
}

export const DailyEntryScreen: React.FC<DailyEntryScreenProps> = ({
  lang = "en",
  todayISO,
  customers,
  entries,
  onSaveEntry,
  onAddCustomer,
  onUpdateCustomer,
  onDeleteCustomer,
  onOpenCalendar,
}) => {
  const t = STRINGS[lang];
  const [activeDirection, setActiveDirection] =
    useState<PartyDirection>("outgoing");
  const [searchQuery, setSearchQuery] = useState("");
  const [statusFilter, setStatusFilter] = useState<"all" | "pending" | "saved">("all");
  const [drafts, setDrafts] = useState<Record<string, DraftValues>>({});
  const [justSavedId, setJustSavedId] = useState<string | null>(null);
  const [mistakeAlert, setMistakeAlert] = useState<MistakeAlertState | null>(null);
  const [showAddModal, setShowAddModal] = useState(false);
  const [editingCustomer, setEditingCustomer] = useState<Customer | null>(null);

  // Add customer / supplier form state
  const [newDirection, setNewDirection] = useState<PartyDirection>("outgoing");
  const [newName, setNewName] = useState("");
  const [newRate, setNewRate] = useState("64");
  const [newDefaultMorning, setNewDefaultMorning] = useState("1.5");
  const [newDefaultEvening, setNewDefaultEvening] = useState("0");
  const [newPrevBalance, setNewPrevBalance] = useState("0");

  const activeCustomersAll = useMemo(
    () => customers.filter((c) => c.status !== "closed"),
    [customers]
  );

  const outgoingCount = useMemo(
    () =>
      activeCustomersAll.filter((c) => (c.direction ?? "outgoing") === "outgoing")
        .length,
    [activeCustomersAll]
  );

  const incomingCount = useMemo(
    () =>
      activeCustomersAll.filter((c) => c.direction === "incoming").length,
    [activeCustomersAll]
  );

  const activeCustomers = useMemo(
    () =>
      activeCustomersAll.filter(
        (c) => (c.direction ?? "outgoing") === activeDirection
      ),
    [activeCustomersAll, activeDirection]
  );

  const customerDirectionById = useMemo(() => {
    const map = new Map<string, PartyDirection>();
    for (const c of customers) {
      map.set(c.id, c.direction ?? "outgoing");
    }
    return map;
  }, [customers]);

  const todayEntriesByCustomer = useMemo(() => {
    const map = new Map<string, DailyEntry>();
    for (const e of entries) {
      if (e.date === todayISO) {
        map.set(e.customerId, e);
      }
    }
    return map;
  }, [entries, todayISO]);

  const { todayOutgoingLiters, todayIncomingLiters, todayNetStockLiters } =
    useMemo(() => {
      let outgoing = 0;
      let incoming = 0;
      for (const e of todayEntriesByCustomer.values()) {
        const qty = e.morningQty + e.eveningQty;
        const dir = customerDirectionById.get(e.customerId) ?? "outgoing";
        if (dir === "incoming") {
          incoming += qty;
        } else {
          outgoing += qty;
        }
      }
      return {
        todayOutgoingLiters: Number(outgoing.toFixed(2)),
        todayIncomingLiters: Number(incoming.toFixed(2)),
        todayNetStockLiters: Number((incoming - outgoing).toFixed(2)),
      };
    }, [todayEntriesByCustomer, customerDirectionById]);

  const savedCount = useMemo(() => {
    return activeCustomers.filter((c) => todayEntriesByCustomer.has(c.id)).length;
  }, [activeCustomers, todayEntriesByCustomer]);

  const openAddModalForDirection = (dir: PartyDirection) => {
    setNewDirection(dir);
    setNewRate(dir === "incoming" ? "58" : "64");
    setNewDefaultMorning(dir === "incoming" ? "10" : "1.5");
    setShowAddModal(true);
  };

  const getDraft = (customer: Customer): DraftValues => {
    if (drafts[customer.id]) return drafts[customer.id];
    const existing = todayEntriesByCustomer.get(customer.id);
    if (existing) {
      return {
        morning: String(existing.morningQty),
        evening: String(existing.eveningQty),
      };
    }
    if (customer.status === "paused") {
      return { morning: "0", evening: "0" };
    }
    return {
      morning: String(customer.defaultMorningQty),
      evening: String(customer.defaultEveningQty),
    };
  };

  const updateDraft = (
    customer: Customer,
    field: "morning" | "evening",
    value: string
  ) => {
    const current = getDraft(customer);
    setDrafts((prev) => ({
      ...prev,
      [customer.id]: {
        ...current,
        [field]: value,
      },
    }));
  };

  const stepDraft = (
    customer: Customer,
    field: "morning" | "evening",
    delta: number
  ) => {
    const current = getDraft(customer);
    const num = Math.max(0, (parseFloat(current[field]) || 0) + delta);
    updateDraft(customer, field, String(Number(num.toFixed(2))));
  };

  const commitSave = (
    customerId: string,
    morningQty: number,
    eveningQty: number
  ) => {
    onSaveEntry(customerId, morningQty, eveningQty);
    setJustSavedId(customerId);
    setTimeout(() => {
      setJustSavedId((curr) => (curr === customerId ? null : curr));
    }, 1800);
  };

  const handleSaveTap = (customer: Customer) => {
    const d = getDraft(customer);
    const m = Math.max(0, parseFloat(d.morning) || 0);
    const e = Math.max(0, parseFloat(d.evening) || 0);
    const enteredTotal = Number((m + e).toFixed(2));
    const usualTotal = Number(
      (customer.defaultMorningQty + customer.defaultEveningQty).toFixed(2)
    );

    // Mistake Shield: > 3x usual daily quantity
    if (usualTotal > 0 && enteredTotal > usualTotal * 3) {
      setMistakeAlert({
        customer,
        morningQty: m,
        eveningQty: e,
        enteredTotal,
        usualTotal,
      });
      return;
    }

    commitSave(customer.id, m, e);
  };

  const filteredCustomers = useMemo(() => {
    const q = searchQuery.trim().toLowerCase();
    return activeCustomers.filter((c) => {
      const matchesSearch = !q || c.name.toLowerCase().includes(q);

      if (!matchesSearch) return false;
      const isSaved = todayEntriesByCustomer.has(c.id);
      if (statusFilter === "pending") return !isSaved;
      if (statusFilter === "saved") return isSaved;
      return true;
    });
  }, [activeCustomers, searchQuery, statusFilter, todayEntriesByCustomer]);

  const handleCreateCustomer = (e: React.FormEvent) => {
    e.preventDefault();
    if (!newName.trim()) return;
    onAddCustomer({
      name: newName.trim(),
      direction: newDirection,
      ratePerLiter: Math.max(1, parseFloat(newRate) || 64),
      defaultMorningQty: Math.max(0, parseFloat(newDefaultMorning) || 0),
      defaultEveningQty: Math.max(0, parseFloat(newDefaultEvening) || 0),
      previousBalance: Math.max(0, parseFloat(newPrevBalance) || 0),
    });
    setActiveDirection(newDirection);
    setNewName("");
    setNewPrevBalance("0");
    setShowAddModal(false);
  };

  const activeHeadlineLiters =
    activeDirection === "incoming" ? todayIncomingLiters : todayOutgoingLiters;

  return (
    <div className="space-y-6">
      {/* Top Daylight Summary Banner */}
      <section className="rounded-2xl bg-slate-900 text-white p-6 md:p-8 space-y-5">
        <div className="flex flex-col md:flex-row md:items-center md:justify-between gap-5">
          <div className="space-y-1.5">
            <p className="text-sm font-medium text-slate-300">
              {formatDisplayDate(todayISO)} ·{" "}
              {activeDirection === "incoming"
                ? lang === "hi"
                  ? "आज का दूध आना (आवक)"
                  : "Daily Milk Collection (Incoming)"
                : lang === "hi"
                ? "आज का दूध जाना (बिक्री)"
                : "Daily Milk Distribution (Outgoing)"}
            </p>
            <h1 className="text-3xl md:text-4xl font-bold tracking-tight font-mono tabular-nums">
              {activeDirection === "incoming"
                ? t.aajIncomingLabel
                : t.aajOutgoingLabel}
              : {activeHeadlineLiters} {t.literUnit}
            </h1>
            <p className="text-sm text-slate-300">
              {savedCount} / {activeCustomers.length} {t.recordedCount}
            </p>
          </div>

          <div className="flex flex-wrap items-center gap-3 shrink-0">
            <button
              type="button"
              onClick={() => openAddModalForDirection(activeDirection)}
              className="min-h-[48px] px-5 py-3 rounded-xl bg-blue-600 hover:bg-blue-500 active:scale-[0.98] text-white font-semibold text-sm flex items-center gap-2 transition-all whitespace-nowrap shrink-0 cursor-pointer"
            >
              <UserPlus className="w-5 h-5" />
              <span>
                {activeDirection === "incoming"
                  ? t.addSupplierBtn
                  : t.addCustomerBtn}
              </span>
            </button>
          </div>
        </div>

        {/* Dual Live Totals Strip: Aana + Jaana + Bacha */}
        <div className="grid grid-cols-3 gap-3 pt-4 border-t border-slate-800">
          <div>
            <p className="text-xs text-slate-400">{t.aajIncomingLabel}</p>
            <p className="text-lg md:text-xl font-bold font-mono tabular-nums text-emerald-400">
              +{todayIncomingLiters} L
            </p>
          </div>
          <div>
            <p className="text-xs text-slate-400">{t.aajOutgoingLabel}</p>
            <p className="text-lg md:text-xl font-bold font-mono tabular-nums text-sky-400">
              −{todayOutgoingLiters} L
            </p>
          </div>
          <div>
            <p className="text-xs text-slate-400">{t.aajNetLabel}</p>
            <p
              className={`text-lg md:text-xl font-bold font-mono tabular-nums ${
                todayNetStockLiters >= 0 ? "text-white" : "text-amber-400"
              }`}
            >
              {todayNetStockLiters} L
            </p>
          </div>
        </div>
      </section>

      {/* Doodh Jaana / Doodh Aana Mode Switcher */}
      <section className="grid grid-cols-2 gap-3">
        <button
          type="button"
          onClick={() => setActiveDirection("outgoing")}
          className={`min-h-[52px] px-4 py-3 rounded-2xl border font-bold text-sm md:text-base flex items-center justify-center gap-2 transition-colors cursor-pointer ${
            activeDirection === "outgoing"
              ? "bg-slate-900 border-slate-900 text-white"
              : "bg-white border-slate-200 text-slate-700 hover:bg-slate-50"
          }`}
        >
          <ArrowUpRight className="w-4 h-4" />
          <span>
            {t.outgoingTab} ({outgoingCount})
          </span>
        </button>

        <button
          type="button"
          onClick={() => setActiveDirection("incoming")}
          className={`min-h-[52px] px-4 py-3 rounded-2xl border font-bold text-sm md:text-base flex items-center justify-center gap-2 transition-colors cursor-pointer ${
            activeDirection === "incoming"
              ? "bg-emerald-700 border-emerald-700 text-white"
              : "bg-white border-slate-200 text-slate-700 hover:bg-slate-50"
          }`}
        >
          <ArrowDownLeft className="w-4 h-4" />
          <span>
            {t.incomingTab} ({incomingCount})
          </span>
        </button>
      </section>

      {/* Search & Filter Toolbar */}
      <section className="flex flex-col md:flex-row gap-4 items-stretch md:items-center justify-between">
        <div className="relative flex-1">
          <Search className="w-5 h-5 text-slate-400 absolute left-4 top-1/2 -translate-y-1/2 pointer-events-none" />
          <input
            type="text"
            value={searchQuery}
            onChange={(e) => setSearchQuery(e.target.value)}
            placeholder={t.searchCustomerPlaceholder}
            className="w-full min-h-[48px] pl-12 pr-4 py-3 bg-white border border-slate-200 rounded-xl text-base text-slate-900 placeholder:text-slate-400 focus:outline-none focus:ring-2 focus:ring-blue-600"
          />
        </div>

        <div className="flex items-center gap-1 p-1 bg-slate-200/70 rounded-xl shrink-0">
          <button
            type="button"
            onClick={() => setStatusFilter("all")}
            className={`min-h-[40px] px-4 py-2 text-sm font-semibold rounded-lg transition-colors whitespace-nowrap shrink-0 cursor-pointer ${
              statusFilter === "all"
                ? "bg-white text-slate-900 shadow-xs"
                : "text-slate-600 hover:text-slate-900"
            }`}
          >
            {t.filterAll} ({activeCustomers.length})
          </button>
          <button
            type="button"
            onClick={() => setStatusFilter("pending")}
            className={`min-h-[40px] px-4 py-2 text-sm font-semibold rounded-lg transition-colors whitespace-nowrap shrink-0 cursor-pointer ${
              statusFilter === "pending"
                ? "bg-white text-slate-900 shadow-xs"
                : "text-slate-600 hover:text-slate-900"
            }`}
          >
            {t.filterPending} ({activeCustomers.length - savedCount})
          </button>
          <button
            type="button"
            onClick={() => setStatusFilter("saved")}
            className={`min-h-[40px] px-4 py-2 text-sm font-semibold rounded-lg transition-colors whitespace-nowrap shrink-0 cursor-pointer ${
              statusFilter === "saved"
                ? "bg-white text-slate-900 shadow-xs"
                : "text-slate-600 hover:text-slate-900"
            }`}
          >
            {t.filterSaved} ({savedCount})
          </button>
        </div>
      </section>

      {/* Customer / Supplier Daily Entry List */}
      {activeCustomers.length === 0 ? (
        <div className="bg-white border border-slate-200 rounded-2xl p-8 md:p-12 text-center space-y-4">
          <p className="text-xl font-bold text-slate-900">
            {activeDirection === "incoming"
              ? lang === "hi"
                ? "अभी दूध देने वाला कोई सप्लायर नहीं जुड़ा है"
                : "Abhi koi doodh dene wala (supplier) nahi juda hai"
              : lang === "hi"
              ? "अभी कोई ग्राहक नहीं जुड़ा है"
              : "Abhi koi grahak nahi juda hai"}
          </p>
          <p className="text-sm text-slate-600 max-w-md mx-auto">
            {activeDirection === "incoming"
              ? lang === "hi"
                ? "जहाँ से दूध आता है (किसान / डेयरी फार्म) उन्हें खुद जोड़ें और रोज़ सुबह-शाम की आवक लिखें।"
                : "Jahan se doodh aata hai (kisan / dairy farm) unhe khud jodein aur roz subah-shaam ki aawak likhein."
              : lang === "hi"
              ? "अपने दूध के ग्राहकों को खुद जोड़ें, रोज़ का हिसाब लिखें और महीने का बिल बनाएं।"
              : "Apne doodh ke grahakon ko khud jodein, roz ka hisab likhein aur mahine ka bill banayein."}
          </p>
          <div className="pt-2">
            <button
              type="button"
              onClick={() => openAddModalForDirection(activeDirection)}
              className="min-h-[48px] px-6 py-3 rounded-xl bg-blue-700 hover:bg-blue-600 text-white font-bold text-base inline-flex items-center gap-2 cursor-pointer"
            >
              <UserPlus className="w-5 h-5" />
              <span>
                {activeDirection === "incoming"
                  ? t.addSupplierBtn
                  : t.addCustomerBtn}
              </span>
            </button>
          </div>
        </div>
      ) : filteredCustomers.length === 0 ? (
        <div className="bg-white border border-slate-200 rounded-2xl p-10 text-center space-y-2">
          <p className="text-lg font-semibold text-slate-900">
            {lang === "hi" ? "कोई ग्राहक नहीं मिला" : "Koi grahak nahi mila"}
          </p>
          <p className="text-sm text-slate-600">
            {lang === "hi"
              ? "फ़िल्टर बदलें या नया ग्राहक जोड़ें।"
              : "Filter badlein ya naya grahak jodein."}
          </p>
        </div>
      ) : (
        <div className="grid grid-cols-1 lg:grid-cols-2 gap-4">
          {filteredCustomers.map((customer) => {
            const draft = getDraft(customer);
            const savedEntry = todayEntriesByCustomer.get(customer.id);
            const isPaused = customer.status === "paused";
            const isJustSaved = justSavedId === customer.id;
            const usualDaily = Number(
              (customer.defaultMorningQty + customer.defaultEveningQty).toFixed(2)
            );

            return (
              <article
                key={customer.id}
                className="bg-white border border-slate-200 rounded-2xl p-5 flex flex-col justify-between gap-5"
              >
                {/* Header Row: Name + Unboxed Metadata + Calendar Link */}
                <div className="flex items-start justify-between gap-4">
                  <div className="min-w-0 space-y-1">
                    <div className="flex items-center gap-2.5 flex-wrap">
                      <h2 className="text-xl font-bold text-slate-900 truncate">
                        {customer.name}
                      </h2>
                      {isPaused && (
                        <span className="text-xs font-semibold text-amber-800 bg-amber-100 px-2 py-0.5 rounded-md">
                          {t.pausedTag}
                        </span>
                      )}
                      {savedEntry && !isPaused && (
                        <span className="text-xs font-semibold text-emerald-800 bg-emerald-100 px-2 py-0.5 rounded-md inline-flex items-center gap-1">
                          <Check className="w-3.5 h-3.5" />
                          <span>
                            {t.filterSaved}:{" "}
                            <span className="font-mono tabular-nums">
                              {Number(
                                (savedEntry.morningQty + savedEntry.eveningQty).toFixed(2)
                              )}
                              L
                            </span>
                          </span>
                        </span>
                      )}
                    </div>
                    <p className="text-sm text-slate-600 font-mono tabular-nums">
                      ₹{customer.ratePerLiter}/L · {lang === "hi" ? "रोज़" : "Roz"} {usualDaily}L
                    </p>
                  </div>

                  <div className="flex items-center gap-2 shrink-0">
                    <button
                      type="button"
                      onClick={() => setEditingCustomer(customer)}
                      aria-label={`Edit ${customer.name}`}
                      className="min-h-[44px] min-w-[44px] px-3 py-2 rounded-xl border border-slate-200 hover:bg-slate-50 text-slate-700 text-xs font-semibold flex items-center gap-1.5 transition-colors cursor-pointer"
                    >
                      <Pencil className="w-4 h-4" />
                      <span>{lang === "hi" ? "एडिट" : "Edit"}</span>
                    </button>
                    <button
                      type="button"
                      onClick={() => onOpenCalendar(customer.id)}
                      aria-label={`Open ${customer.name} calendar`}
                      className="min-h-[44px] min-w-[44px] px-3 py-2 rounded-xl border border-slate-200 hover:bg-slate-50 text-slate-700 text-xs font-semibold flex items-center gap-1.5 transition-colors cursor-pointer"
                    >
                      <CalendarDays className="w-4 h-4" />
                      <span>{t.khataBtn}</span>
                    </button>
                  </div>
                </div>

                {/* Quick Entry Row: Subah + Shaam + 1-Tap Save */}
                <div className="grid grid-cols-1 sm:grid-cols-[1fr_1fr_auto] gap-3 items-end">
                  {/* Morning Input */}
                  <div>
                    <label className="block text-xs font-semibold text-slate-700 mb-1.5">
                      {t.morningLabel}
                    </label>
                    <div className="flex items-center border border-slate-300 rounded-xl overflow-hidden bg-slate-50 focus-within:ring-2 focus-within:ring-blue-600 focus-within:bg-white">
                      <button
                        type="button"
                        onClick={() => stepDraft(customer, "morning", -0.5)}
                        className="min-h-[48px] w-11 flex items-center justify-center text-lg font-bold text-slate-700 hover:bg-slate-200/70 transition-colors cursor-pointer"
                        aria-label="Decrease morning quantity"
                      >
                        −
                      </button>
                      <input
                        type="number"
                        step="0.25"
                        min="0"
                        value={draft.morning}
                        onChange={(e) =>
                          updateDraft(customer, "morning", e.target.value)
                        }
                        className="w-full min-h-[48px] text-center font-mono tabular-nums text-lg font-bold text-slate-900 bg-transparent focus:outline-none"
                      />
                      <button
                        type="button"
                        onClick={() => stepDraft(customer, "morning", 0.5)}
                        className="min-h-[48px] w-11 flex items-center justify-center text-lg font-bold text-slate-700 hover:bg-slate-200/70 transition-colors cursor-pointer"
                        aria-label="Increase morning quantity"
                      >
                        +
                      </button>
                    </div>
                  </div>

                  {/* Evening Input */}
                  <div>
                    <label className="block text-xs font-semibold text-slate-700 mb-1.5">
                      {t.eveningLabel}
                    </label>
                    <div className="flex items-center border border-slate-300 rounded-xl overflow-hidden bg-slate-50 focus-within:ring-2 focus-within:ring-blue-600 focus-within:bg-white">
                      <button
                        type="button"
                        onClick={() => stepDraft(customer, "evening", -0.5)}
                        className="min-h-[48px] w-11 flex items-center justify-center text-lg font-bold text-slate-700 hover:bg-slate-200/70 transition-colors cursor-pointer"
                        aria-label="Decrease evening quantity"
                      >
                        −
                      </button>
                      <input
                        type="number"
                        step="0.25"
                        min="0"
                        value={draft.evening}
                        onChange={(e) =>
                          updateDraft(customer, "evening", e.target.value)
                        }
                        className="w-full min-h-[48px] text-center font-mono tabular-nums text-lg font-bold text-slate-900 bg-transparent focus:outline-none"
                      />
                      <button
                        type="button"
                        onClick={() => stepDraft(customer, "evening", 0.5)}
                        className="min-h-[48px] w-11 flex items-center justify-center text-lg font-bold text-slate-700 hover:bg-slate-200/70 transition-colors cursor-pointer"
                        aria-label="Increase evening quantity"
                      >
                        +
                      </button>
                    </div>
                  </div>

                  {/* 1-Tap Save Button */}
                  <button
                    type="button"
                    onClick={() => handleSaveTap(customer)}
                    className={`min-h-[48px] px-6 rounded-xl font-bold text-base flex items-center justify-center gap-2 transition-all active:scale-[0.98] whitespace-nowrap shrink-0 cursor-pointer ${
                      isJustSaved
                        ? "bg-emerald-700 text-white"
                        : savedEntry
                        ? "bg-slate-900 hover:bg-slate-800 text-white"
                        : "bg-emerald-700 hover:bg-emerald-600 text-white"
                    }`}
                  >
                    <Check className="w-5 h-5" />
                    <span>{isJustSaved ? t.savedBtn : t.saveBtn}</span>
                  </button>
                </div>
              </article>
            );
          })}
        </div>
      )}

      {/* Mistake Shield Modal */}
      {mistakeAlert && (
        <div
          className="fixed inset-0 z-50 bg-slate-950/60 backdrop-blur-xs flex items-center justify-center p-4"
          role="dialog"
          aria-modal="true"
        >
          <div className="bg-white rounded-2xl border border-slate-200 max-w-md w-full p-6 space-y-5 shadow-xl">
            <div className="flex items-start gap-3">
              <div className="w-12 h-12 rounded-xl bg-amber-100 text-amber-800 flex items-center justify-center shrink-0">
                <AlertTriangle className="w-6 h-6" />
              </div>
              <div className="space-y-1">
                <h3 className="text-xl font-bold text-slate-900">
                  {t.mistakeTitle}
                </h3>
                <p className="text-sm text-slate-600">
                  {mistakeAlert.customer.name}
                </p>
              </div>
            </div>

            <p className="text-lg font-semibold text-slate-900 bg-amber-50 border border-amber-200 rounded-xl p-4">
              {lang === "hi" ? (
                <>
                  क्या आपने गलती से{" "}
                  <span className="font-mono tabular-nums text-amber-900 underline">
                    {mistakeAlert.enteredTotal}L
                  </span>{" "}
                  लिख दिया है? रोज़{" "}
                  <span className="font-mono tabular-nums">
                    {mistakeAlert.usualTotal}L
                  </span>{" "}
                  जाता है।
                </>
              ) : (
                <>
                  Kya aapne galti se{" "}
                  <span className="font-mono tabular-nums text-amber-900 underline">
                    {mistakeAlert.enteredTotal}L
                  </span>{" "}
                  likh diya hai? Roz{" "}
                  <span className="font-mono tabular-nums">
                    {mistakeAlert.usualTotal}L
                  </span>{" "}
                  jata hai.
                </>
              )}
            </p>

            <div className="grid grid-cols-2 gap-3">
              <button
                type="button"
                onClick={() => setMistakeAlert(null)}
                className="min-h-[48px] px-4 py-3 rounded-xl border border-slate-300 text-slate-900 font-bold text-base hover:bg-slate-50 cursor-pointer"
              >
                {t.mistakeCancel}
              </button>
              <button
                type="button"
                onClick={() => {
                  commitSave(
                    mistakeAlert.customer.id,
                    mistakeAlert.morningQty,
                    mistakeAlert.eveningQty
                  );
                  setMistakeAlert(null);
                }}
                className="min-h-[48px] px-4 py-3 rounded-xl bg-amber-700 hover:bg-amber-600 text-white font-bold text-base cursor-pointer"
              >
                {t.mistakeConfirm}
              </button>
            </div>
          </div>
        </div>
      )}

      {/* Add Customer Modal */}
      {showAddModal && (
        <div
          className="fixed inset-0 z-50 bg-slate-950/60 backdrop-blur-xs flex items-center justify-center p-4"
          role="dialog"
          aria-modal="true"
        >
          <form
            onSubmit={handleCreateCustomer}
            className="bg-white rounded-2xl border border-slate-200 max-w-lg w-full p-6 space-y-4 shadow-xl"
          >
            <div className="flex items-center justify-between">
              <h3 className="text-xl font-bold text-slate-900">
                {newDirection === "incoming"
                  ? lang === "hi"
                    ? "नया दूध देने वाला जोड़ें"
                    : "Naya Doodh Dene Wala (Supplier) Jodein"
                  : lang === "hi"
                  ? "नया ग्राहक जोड़ें"
                  : "Naya Grahak (Customer) Jodein"}
              </h3>
              <button
                type="button"
                onClick={() => setShowAddModal(false)}
                className="min-h-[40px] min-w-[40px] flex items-center justify-center rounded-lg hover:bg-slate-100 text-slate-600 cursor-pointer"
              >
                <X className="w-5 h-5" />
              </button>
            </div>

            {/* Direction Toggle inside Add Modal */}
            <div className="grid grid-cols-2 gap-2 p-1 bg-slate-100 rounded-xl">
              <button
                type="button"
                onClick={() => setNewDirection("outgoing")}
                className={`min-h-[40px] px-3 py-1.5 rounded-lg text-xs font-bold transition-colors cursor-pointer ${
                  newDirection === "outgoing"
                    ? "bg-white text-slate-900 shadow-xs"
                    : "text-slate-600 hover:text-slate-900"
                }`}
              >
                {t.outgoingTab}
              </button>
              <button
                type="button"
                onClick={() => setNewDirection("incoming")}
                className={`min-h-[40px] px-3 py-1.5 rounded-lg text-xs font-bold transition-colors cursor-pointer ${
                  newDirection === "incoming"
                    ? "bg-emerald-700 text-white shadow-xs"
                    : "text-slate-600 hover:text-slate-900"
                }`}
              >
                {t.incomingTab}
              </button>
            </div>

            <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
              <div>
                <label className="block text-sm font-semibold text-slate-700 mb-1">
                  {newDirection === "incoming"
                    ? lang === "hi"
                      ? "दूध देने वाले का नाम"
                      : "Supplier / Kisan ka Naam"
                    : lang === "hi"
                    ? "ग्राहक का नाम"
                    : "Grahak ka Naam"}
                </label>
                <input
                  type="text"
                  required
                  value={newName}
                  onChange={(e) => setNewName(e.target.value)}
                  placeholder={lang === "hi" ? "जैसे राजेश यादव" : "e.g. Rajesh Kumar"}
                  className="w-full min-h-[44px] px-3.5 py-2 border border-slate-300 rounded-xl text-base"
                />
              </div>

              <div>
                <label className="block text-sm font-semibold text-slate-700 mb-1">
                  {lang === "hi" ? "रेट प्रति लीटर (₹)" : "Rate per Liter (₹)"}
                </label>
                <input
                  type="number"
                  required
                  min="1"
                  value={newRate}
                  onChange={(e) => setNewRate(e.target.value)}
                  className="w-full min-h-[44px] px-3.5 py-2 border border-slate-300 rounded-xl text-base font-mono"
                />
              </div>

              <div>
                <label className="block text-sm font-semibold text-slate-700 mb-1">
                  {lang === "hi" ? "रोज़ सुबह (लीटर)" : "Roz Subah (Liters)"}
                </label>
                <input
                  type="number"
                  step="0.25"
                  min="0"
                  value={newDefaultMorning}
                  onChange={(e) => setNewDefaultMorning(e.target.value)}
                  className="w-full min-h-[44px] px-3.5 py-2 border border-slate-300 rounded-xl text-base font-mono"
                />
              </div>

              <div>
                <label className="block text-sm font-semibold text-slate-700 mb-1">
                  {lang === "hi" ? "रोज़ शाम (लीटर)" : "Roz Shaam (Liters)"}
                </label>
                <input
                  type="number"
                  step="0.25"
                  min="0"
                  value={newDefaultEvening}
                  onChange={(e) => setNewDefaultEvening(e.target.value)}
                  className="w-full min-h-[44px] px-3.5 py-2 border border-slate-300 rounded-xl text-base font-mono"
                />
              </div>

              <div className="sm:col-span-2">
                <label className="block text-sm font-semibold text-slate-700 mb-1">
                  {lang === "hi"
                    ? "पिछला बाकी बैलेंस (₹)"
                    : "Pichla Baaki Balance (₹)"}
                </label>
                <input
                  type="number"
                  min="0"
                  value={newPrevBalance}
                  onChange={(e) => setNewPrevBalance(e.target.value)}
                  className="w-full min-h-[44px] px-3.5 py-2 border border-slate-300 rounded-xl text-base font-mono"
                />
              </div>
            </div>

            <div className="flex justify-end gap-3 pt-2">
              <button
                type="button"
                onClick={() => setShowAddModal(false)}
                className="min-h-[44px] px-4 py-2 rounded-xl border border-slate-300 font-semibold text-slate-700 cursor-pointer"
              >
                {lang === "hi" ? "रद्द करें" : "Cancel"}
              </button>
              <button
                type="submit"
                className="min-h-[44px] px-5 py-2 rounded-xl bg-blue-700 hover:bg-blue-600 text-white font-semibold flex items-center gap-1.5 cursor-pointer"
              >
                <Plus className="w-4 h-4" />
                <span>{lang === "hi" ? "ग्राहक सेव करें" : "Grahak Save Karein"}</span>
              </button>
            </div>
          </form>
        </div>
      )}

      {/* Edit Customer / Supplier Account Modal */}
      {editingCustomer && (
        <EditAccountModal
          customer={editingCustomer}
          lang={lang}
          onClose={() => setEditingCustomer(null)}
          onSave={(id, updates) => {
            setDrafts((prev) => {
              const next = { ...prev };
              delete next[id];
              return next;
            });
            onUpdateCustomer(id, updates);
          }}
          onDelete={onDeleteCustomer}
        />
      )}
    </div>
  );
};
