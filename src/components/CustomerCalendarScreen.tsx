import React, { useMemo, useState } from "react";
import {
  Ban,
  FileText,
  PauseCircle,
  Pencil,
  PlayCircle,
  RotateCcw,
} from "lucide-react";
import { Customer, DailyEntry, PaymentRecord } from "../types/ledger";
import { Language, STRINGS } from "../utils/i18n";
import {
  calculateCustomerMonthBill,
  formatDisplayDate,
  getMonthKey,
} from "../utils/ledgerStore";
import { EditAccountModal } from "./EditAccountModal";

interface CustomerCalendarScreenProps {
  lang?: Language;
  todayISO: string;
  customers: Customer[];
  entries: DailyEntry[];
  payments: PaymentRecord[];
  selectedCustomerId: string;
  onSelectCustomer: (id: string) => void;
  onTogglePause: (customerId: string) => void;
  onMidMonthStop: (customerId: string) => void;
  onReopenCustomer: (customerId: string) => void;
  onGenerateBill: (customerId: string) => void;
  onUpdateCustomer: (
    customerId: string,
    updates: Partial<Omit<Customer, "id" | "createdAt">>
  ) => void;
  onDeleteCustomer: (customerId: string) => void;
  onSaveDayEntry: (
    customerId: string,
    date: string,
    morningQty: number,
    eveningQty: number
  ) => void;
  onGoToDaily?: () => void;
}

export const CustomerCalendarScreen: React.FC<CustomerCalendarScreenProps> = ({
  lang = "en",
  todayISO,
  customers,
  entries,
  payments,
  selectedCustomerId,
  onSelectCustomer,
  onTogglePause,
  onMidMonthStop,
  onReopenCustomer,
  onGenerateBill,
  onUpdateCustomer,
  onDeleteCustomer,
  onSaveDayEntry,
  onGoToDaily,
}) => {
  const currentMonthKey = getMonthKey(todayISO);
  const [selectedMonthKey, setSelectedMonthKey] = useState(currentMonthKey);
  const [confirmStopCustomer, setConfirmStopCustomer] = useState<Customer | null>(null);
  const [showEditModal, setShowEditModal] = useState(false);
  const [editingDate, setEditingDate] = useState<string | null>(null);
  const [editMorning, setEditMorning] = useState("0");
  const [editEvening, setEditEvening] = useState("0");

  const customer =
    customers.find((c) => c.id === selectedCustomerId) ?? customers[0];

  const [yearNum, monthNum] = selectedMonthKey.split("-").map(Number);
  const daysInMonth = new Date(yearNum, monthNum, 0).getDate();
  const monthLabel = new Date(yearNum, monthNum - 1, 1).toLocaleDateString(
    "en-IN",
    { month: "long", year: "numeric" }
  );

  const monthEntriesMap = useMemo(() => {
    const map = new Map<string, DailyEntry>();
    if (!customer) return map;
    for (const e of entries) {
      if (e.customerId === customer.id && e.date.startsWith(selectedMonthKey)) {
        map.set(e.date, e);
      }
    }
    return map;
  }, [entries, customer, selectedMonthKey]);

  const billSummary = useMemo(() => {
    if (!customer) return null;
    return calculateCustomerMonthBill(
      customer,
      entries,
      payments,
      selectedMonthKey,
      customer.status === "closed" ? customer.closedAtDate : undefined
    );
  }, [customer, entries, payments, selectedMonthKey]);

  const midMonthEstimate = useMemo(() => {
    if (!confirmStopCustomer) return null;
    return calculateCustomerMonthBill(
      confirmStopCustomer,
      entries,
      payments,
      currentMonthKey,
      todayISO
    );
  }, [confirmStopCustomer, entries, payments, currentMonthKey, todayISO]);

  if (!customer || !billSummary) {
    return (
      <div className="bg-white border border-slate-200 rounded-2xl p-8 md:p-12 text-center space-y-4">
        <p className="text-xl font-bold text-slate-900">
          {lang === "hi"
            ? "अभी कोई ग्राहक नहीं जुड़ा है"
            : "Abhi koi grahak nahi juda hai"}
        </p>
        <p className="text-sm text-slate-600">
          {lang === "hi"
            ? "कैलेंडर और खाता देखने के लिए पहले रोज़ के हिसाब से ग्राहक जोड़ें।"
            : "Calendar aur khata dekhne ke liye pehle Daily Entry me naya grahak jodein."}
        </p>
        {onGoToDaily && (
          <button
            type="button"
            onClick={onGoToDaily}
            className="min-h-[44px] px-5 py-2.5 rounded-xl bg-blue-700 hover:bg-blue-600 text-white font-bold text-sm cursor-pointer"
          >
            {STRINGS[lang].addCustomerBtn}
          </button>
        )}
      </div>
    );
  }

  const openDateEditor = (dateStr: string) => {
    const existing = monthEntriesMap.get(dateStr);
    setEditingDate(dateStr);
    setEditMorning(String(existing?.morningQty ?? customer.defaultMorningQty));
    setEditEvening(String(existing?.eveningQty ?? customer.defaultEveningQty));
  };

  const handleSaveEditedDay = (e: React.FormEvent) => {
    e.preventDefault();
    if (!editingDate) return;
    onSaveDayEntry(
      customer.id,
      editingDate,
      Math.max(0, parseFloat(editMorning) || 0),
      Math.max(0, parseFloat(editEvening) || 0)
    );
    setEditingDate(null);
  };

  // Build list of available months (current and previous)
  const prevMonthDate = new Date(yearNum, monthNum - 2, 1);
  const currentNow = new Date(todayISO);
  const monthOptions = [
    getMonthKey(todayISO),
    `${currentNow.getMonth() === 0 ? currentNow.getFullYear() - 1 : currentNow.getFullYear()}-${String(
      currentNow.getMonth() === 0 ? 12 : currentNow.getMonth()
    ).padStart(2, "0")}`,
  ];
  void prevMonthDate;

  return (
    <div className="space-y-6">
      {/* Customer Selector & Profile Strip */}
      <section className="bg-white border border-slate-200 rounded-2xl p-5 md:p-6 space-y-5">
        <div className="flex flex-col md:flex-row md:items-center justify-between gap-4">
          <div className="space-y-1">
            <p className="text-xs font-semibold text-slate-500">
              {STRINGS[lang].calendarHeading}
            </p>
            <div className="flex flex-wrap items-center gap-3">
              <select
                value={customer.id}
                onChange={(e) => onSelectCustomer(e.target.value)}
                className="min-h-[44px] px-4 py-2 bg-slate-50 border border-slate-300 rounded-xl text-lg font-bold text-slate-900 focus:outline-none focus:ring-2 focus:ring-blue-600 cursor-pointer"
              >
                {customers.map((c) => {
                  const dirTag =
                    c.direction === "incoming"
                      ? lang === "hi"
                        ? "[दूध आना]"
                        : "[Aana]"
                      : lang === "hi"
                      ? "[दूध जाना]"
                      : "[Jaana]";
                  return (
                    <option key={c.id} value={c.id}>
                      {dirTag} {c.name}{" "}
                      {c.status === "closed"
                        ? "(Closed)"
                        : c.status === "paused"
                        ? "(Chutti)"
                        : ""}
                    </option>
                  );
                })}
              </select>

              <select
                value={selectedMonthKey}
                onChange={(e) => setSelectedMonthKey(e.target.value)}
                className="min-h-[44px] px-4 py-2 bg-slate-50 border border-slate-300 rounded-xl text-sm font-semibold text-slate-800 cursor-pointer"
              >
                {monthOptions.map((mk) => (
                  <option key={mk} value={mk}>
                    {mk}
                  </option>
                ))}
              </select>
            </div>
            <p className="text-sm text-slate-600 font-mono tabular-nums pt-1">
              {customer.direction === "incoming"
                ? lang === "hi"
                  ? "दूध आना (आवक)"
                  : "Doodh Aana (Incoming)"
                : lang === "hi"
                ? "दूध जाना (ग्राहक)"
                : "Doodh Jaana (Outgoing)"}{" "}
              · ₹{customer.ratePerLiter}/L · Roz{" "}
              {customer.defaultMorningQty + customer.defaultEveningQty}L · Status:{" "}
              <span className="font-semibold text-slate-900">
                {customer.status === "active"
                  ? "Chalu (Active)"
                  : customer.status === "paused"
                  ? "Chutti (Paused 0L)"
                  : `Band (Closed ${customer.closedAtDate ?? ""})`}
              </span>
            </p>
          </div>

          <div className="flex flex-wrap items-center gap-5 font-mono tabular-nums">
            <div>
              <p className="text-xs text-slate-500 font-sans">Month Liters</p>
              <p className="text-2xl font-bold text-slate-900">
                {billSummary.totalLiters} L
              </p>
            </div>
            <div>
              <p className="text-xs text-slate-500 font-sans">Estimated Bill</p>
              <p className="text-2xl font-bold text-blue-700">
                ₹{billSummary.grossTotal}
              </p>
            </div>
            <button
              type="button"
              onClick={() => setShowEditModal(true)}
              className="min-h-[44px] px-3.5 py-2 rounded-xl border border-slate-200 hover:bg-slate-50 text-slate-800 font-sans text-xs font-bold flex items-center gap-1.5 transition-colors cursor-pointer"
            >
              <Pencil className="w-4 h-4" />
              <span>{lang === "hi" ? "खाता एडिट" : "Edit Account"}</span>
            </button>
          </div>
        </div>

        {/* 3 Required Action Buttons */}
        <div className="grid grid-cols-1 sm:grid-cols-3 gap-3 pt-2 border-t border-slate-100">
          {customer.status !== "closed" ? (
            <button
              type="button"
              onClick={() => onTogglePause(customer.id)}
              className={`min-h-[48px] px-4 py-3 rounded-xl font-bold text-sm flex items-center justify-center gap-2 transition-colors cursor-pointer ${
                customer.status === "paused"
                  ? "bg-emerald-700 hover:bg-emerald-600 text-white"
                  : "bg-amber-100 hover:bg-amber-200 text-amber-900 border border-amber-300"
              }`}
            >
              {customer.status === "paused" ? (
                <>
                  <PlayCircle className="w-5 h-5" />
                  <span>{STRINGS[lang].resumeBtn}</span>
                </>
              ) : (
                <>
                  <PauseCircle className="w-5 h-5" />
                  <span>{STRINGS[lang].pauseBtn}</span>
                </>
              )}
            </button>
          ) : (
            <button
              type="button"
              onClick={() => onReopenCustomer(customer.id)}
              className="min-h-[48px] px-4 py-3 rounded-xl bg-slate-100 hover:bg-slate-200 text-slate-900 font-bold text-sm flex items-center justify-center gap-2 cursor-pointer"
            >
              <RotateCcw className="w-5 h-5" />
              <span>{lang === "hi" ? "खाता फिर खोलें" : "Re-open Customer"}</span>
            </button>
          )}

          <button
            type="button"
            disabled={customer.status === "closed"}
            onClick={() => setConfirmStopCustomer(customer)}
            className="min-h-[48px] px-4 py-3 rounded-xl bg-red-50 hover:bg-red-100 disabled:opacity-40 text-red-800 border border-red-200 font-bold text-sm flex items-center justify-center gap-2 transition-colors cursor-pointer"
          >
            <Ban className="w-5 h-5" />
            <span>{STRINGS[lang].midMonthStopBtn}</span>
          </button>

          <button
            type="button"
            onClick={() => onGenerateBill(customer.id)}
            className="min-h-[48px] px-4 py-3 rounded-xl bg-blue-700 hover:bg-blue-600 text-white font-bold text-sm flex items-center justify-center gap-2 transition-colors cursor-pointer"
          >
            <FileText className="w-5 h-5" />
            <span>{STRINGS[lang].generateBillBtn}</span>
          </button>
        </div>
      </section>

      {/* Monthly Date-Wise Calendar Grid */}
      <section className="bg-white border border-slate-200 rounded-2xl p-5 md:p-6 space-y-4">
        <div className="flex flex-wrap items-center justify-between gap-2">
          <h2 className="text-lg font-bold text-slate-900">
            {monthLabel} — Date-Wise Milk Record (Click any day to edit)
          </h2>
          <p className="text-xs text-slate-600">
            Delivered: <span className="font-mono font-bold text-emerald-700">{billSummary.daysDelivered} days</span> · Missed (0L):{" "}
            <span className="font-mono font-bold text-red-700">{billSummary.daysMissed} days</span>
          </p>
        </div>

        <div className="grid grid-cols-3 sm:grid-cols-5 md:grid-cols-7 gap-2.5">
          {Array.from({ length: daysInMonth }, (_, idx) => {
            const day = idx + 1;
            const dateStr = `${selectedMonthKey}-${String(day).padStart(2, "0")}`;
            const entry = monthEntriesMap.get(dateStr);
            const totalQty = entry
              ? Number((entry.morningQty + entry.eveningQty).toFixed(2))
              : null;
            const isZero = totalQty === 0;
            const isToday = dateStr === todayISO;
            const shortMonth = new Date(yearNum, monthNum - 1, day).toLocaleDateString(
              "en-IN",
              { month: "short" }
            );

            return (
              <button
                key={dateStr}
                type="button"
                onClick={() => openDateEditor(dateStr)}
                className={`min-h-[76px] p-3 rounded-xl border text-left flex flex-col justify-between transition-colors cursor-pointer ${
                  isZero
                    ? "bg-red-50 border-red-300 hover:bg-red-100"
                    : totalQty !== null
                    ? "bg-emerald-50/70 border-emerald-200 hover:bg-emerald-100/70"
                    : "bg-slate-50 border-slate-200 hover:bg-slate-100"
                } ${isToday ? "ring-2 ring-blue-600" : ""}`}
              >
                <span className="text-xs font-semibold text-slate-600">
                  {day} {shortMonth}
                </span>

                {totalQty === null ? (
                  <span className="text-sm font-mono text-slate-400">No entry</span>
                ) : isZero ? (
                  <span className="text-sm font-mono font-bold text-red-700">
                    0L · Band
                  </span>
                ) : (
                  <div>
                    <span className="text-base font-mono tabular-nums font-bold text-emerald-900">
                      {totalQty}L
                    </span>
                    <span className="block text-[11px] font-mono text-slate-600">
                      S:{entry?.morningQty} / Sh:{entry?.eveningQty}
                    </span>
                  </div>
                )}
              </button>
            );
          })}
        </div>
      </section>

      {/* Edit Day Modal */}
      {editingDate && (
        <div
          className="fixed inset-0 z-50 bg-slate-950/60 backdrop-blur-xs flex items-center justify-center p-4"
          role="dialog"
          aria-modal="true"
        >
          <form
            onSubmit={handleSaveEditedDay}
            className="bg-white rounded-2xl border border-slate-200 max-w-sm w-full p-6 space-y-4 shadow-xl"
          >
            <h3 className="text-lg font-bold text-slate-900">
              Edit {formatDisplayDate(editingDate)} — {customer.name}
            </h3>
            <div className="grid grid-cols-2 gap-3">
              <div>
                <label className="block text-xs font-semibold text-slate-700 mb-1">
                  Subah (L)
                </label>
                <input
                  type="number"
                  step="0.25"
                  min="0"
                  value={editMorning}
                  onChange={(e) => setEditMorning(e.target.value)}
                  className="w-full min-h-[44px] px-3 py-2 border border-slate-300 rounded-xl font-mono text-base"
                />
              </div>
              <div>
                <label className="block text-xs font-semibold text-slate-700 mb-1">
                  Shaam (L)
                </label>
                <input
                  type="number"
                  step="0.25"
                  min="0"
                  value={editEvening}
                  onChange={(e) => setEditEvening(e.target.value)}
                  className="w-full min-h-[44px] px-3 py-2 border border-slate-300 rounded-xl font-mono text-base"
                />
              </div>
            </div>
            <div className="flex justify-end gap-2 pt-2">
              <button
                type="button"
                onClick={() => setEditingDate(null)}
                className="min-h-[44px] px-4 py-2 rounded-xl border border-slate-300 text-slate-700 font-semibold cursor-pointer"
              >
                Cancel
              </button>
              <button
                type="submit"
                className="min-h-[44px] px-5 py-2 rounded-xl bg-blue-700 text-white font-semibold cursor-pointer"
              >
                Save Day
              </button>
            </div>
          </form>
        </div>
      )}

      {/* Mid-Month Stop Confirmation Modal */}
      {confirmStopCustomer && midMonthEstimate && (
        <div
          className="fixed inset-0 z-50 bg-slate-950/60 backdrop-blur-xs flex items-center justify-center p-4"
          role="dialog"
          aria-modal="true"
        >
          <div className="bg-white rounded-2xl border border-slate-200 max-w-md w-full p-6 space-y-4 shadow-xl">
            <h3 className="text-xl font-bold text-slate-900">
              Mid-Month Stop (Beech Mein Band)
            </h3>
            <p className="text-sm text-slate-700">
              {confirmStopCustomer.name} ka hisab 1 tarikh se aaj ({formatDisplayDate(todayISO)}) tak jodkar account band kar diya jayega. Purana data safe rahega.
            </p>
            <div className="bg-slate-50 border border-slate-200 rounded-xl p-4 space-y-1 font-mono tabular-nums text-sm">
              <div className="flex justify-between">
                <span className="font-sans text-slate-600">Total Liters (till today):</span>
                <span className="font-bold">{midMonthEstimate.totalLiters} L</span>
              </div>
              <div className="flex justify-between">
                <span className="font-sans text-slate-600">Milk Amount (@ ₹{confirmStopCustomer.ratePerLiter}):</span>
                <span>₹{midMonthEstimate.milkAmount}</span>
              </div>
              <div className="flex justify-between">
                <span className="font-sans text-slate-600">Previous Balance:</span>
                <span>₹{midMonthEstimate.previousBalance}</span>
              </div>
              <div className="flex justify-between pt-2 border-t border-slate-200 text-base font-bold text-red-700">
                <span className="font-sans">Exact Settlement Bill:</span>
                <span>₹{midMonthEstimate.remainingBalance}</span>
              </div>
            </div>
            <div className="grid grid-cols-2 gap-3">
              <button
                type="button"
                onClick={() => setConfirmStopCustomer(null)}
                className="min-h-[48px] px-4 py-2 rounded-xl border border-slate-300 font-bold text-slate-800 cursor-pointer"
              >
                Cancel
              </button>
              <button
                type="button"
                onClick={() => {
                  onMidMonthStop(confirmStopCustomer.id);
                  setConfirmStopCustomer(null);
                }}
                className="min-h-[48px] px-4 py-2 rounded-xl bg-red-700 hover:bg-red-600 text-white font-bold cursor-pointer"
              >
                Confirm Band Karein
              </button>
            </div>
          </div>
        </div>
      )}

      {showEditModal && (
        <EditAccountModal
          customer={customer}
          lang={lang}
          onClose={() => setShowEditModal(false)}
          onSave={onUpdateCustomer}
          onDelete={onDeleteCustomer}
        />
      )}
    </div>
  );
};
