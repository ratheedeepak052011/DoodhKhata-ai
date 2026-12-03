import React, { useMemo, useState } from "react";
import {
  CheckCircle2,
  Copy,
  IndianRupee,
  Printer,
  Share2,
} from "lucide-react";
import { Customer, DailyEntry, PaymentRecord } from "../types/ledger";
import { Language, STRINGS } from "../utils/i18n";
import {
  calculateCustomerMonthBill,
  formatDisplayDate,
  getMonthKey,
} from "../utils/ledgerStore";

interface AutoBillScreenProps {
  lang?: Language;
  todayISO: string;
  customers: Customer[];
  entries: DailyEntry[];
  payments: PaymentRecord[];
  selectedCustomerId: string;
  adminName?: string;
  adminPhone?: string;
  onSelectCustomer: (id: string) => void;
  onRecordPayment: (
    customerId: string,
    amount: number,
    monthKey: string,
    note: string
  ) => void;
  onGoToDaily?: () => void;
}

export const AutoBillScreen: React.FC<AutoBillScreenProps> = ({
  lang = "en",
  todayISO,
  customers,
  entries,
  payments,
  selectedCustomerId,
  adminName = "Dairy Admin",
  adminPhone = "",
  onSelectCustomer,
  onRecordPayment,
  onGoToDaily,
}) => {
  const t = STRINGS[lang];
  const currentMonthKey = getMonthKey(todayISO);
  const [selectedMonthKey, setSelectedMonthKey] = useState(currentMonthKey);
  const [payAmount, setPayAmount] = useState("");
  const [payNote, setPayNote] = useState("Cash jama");
  const [copiedMsg, setCopiedMsg] = useState(false);

  const customer =
    customers.find((c) => c.id === selectedCustomerId) ?? customers[0];

  const bill = useMemo(() => {
    if (!customer) return null;
    return calculateCustomerMonthBill(
      customer,
      entries,
      payments,
      selectedMonthKey,
      customer.status === "closed" ? customer.closedAtDate : undefined
    );
  }, [customer, entries, payments, selectedMonthKey]);

  const customerPayments = useMemo(() => {
    if (!customer) return [];
    return payments
      .filter((p) => p.customerId === customer.id && p.monthKey === selectedMonthKey)
      .sort((a, b) => b.date.localeCompare(a.date));
  }, [payments, customer, selectedMonthKey]);

  if (!customer || !bill) {
    return (
      <div className="bg-white border border-slate-200 rounded-2xl p-8 md:p-12 text-center space-y-4">
        <p className="text-xl font-bold text-slate-900">
          {lang === "hi"
            ? "अभी कोई ग्राहक नहीं जुड़ा है"
            : "Abhi koi grahak nahi juda hai"}
        </p>
        <p className="text-sm text-slate-600">
          {lang === "hi"
            ? "मासिक बिल और व्हाट्सऐप रसीद बनाने के लिए पहले ग्राहक जोड़ें।"
            : "Monthly bill aur WhatsApp receipt banane ke liye pehle naya grahak jodein."}
        </p>
        {onGoToDaily && (
          <button
            type="button"
            onClick={onGoToDaily}
            className="min-h-[44px] px-5 py-2.5 rounded-xl bg-blue-700 hover:bg-blue-600 text-white font-bold text-sm cursor-pointer"
          >
            {t.addCustomerBtn}
          </button>
        )}
      </div>
    );
  }

  const isIncoming = customer.direction === "incoming";

  const whatsappText = [
    `Namaste ${customer.name} ji,`,
    isIncoming
      ? `DoodhKhata AI — Doodh Aana Hisab (${selectedMonthKey}):`
      : `DoodhKhata AI — Monthly Milk Bill (${selectedMonthKey}):`,
    `• Kul Doodh: ${bill.totalLiters} Liter (Subah ${bill.morningLiters}L + Shaam ${bill.eveningLiters}L)`,
    `• Rate: ₹${customer.ratePerLiter}/L = ₹${bill.milkAmount}`,
    `• Pichla Baaki: ₹${bill.previousBalance}`,
    `• Kul Hisab (Grand Total): ₹${bill.grossTotal}`,
    isIncoming
      ? `• Diya Hua (Paid): ₹${bill.paidAmount}`
      : `• Jama Hua (Paid): ₹${bill.paidAmount}`,
    isIncoming
      ? `• Dena Baaki (Payable Due): ₹${bill.remainingBalance}`
      : `• Abhi Baaki (Balance Due): ₹${bill.remainingBalance}`,
    `• Days Recorded: ${bill.daysDelivered} | Missed (0L): ${bill.daysMissed}`,
    adminPhone ? `• Contact (${adminName}): ${adminPhone}` : "",
    `Dhanyavaad!`,
  ]
    .filter(Boolean)
    .join("\n");

  const whatsappUrl = `https://wa.me/?text=${encodeURIComponent(
    whatsappText
  )}`;

  const handleCopySummary = async () => {
    try {
      await navigator.clipboard.writeText(whatsappText);
      setCopiedMsg(true);
      setTimeout(() => setCopiedMsg(false), 2000);
    } catch {
      // Clipboard fallback ignored
    }
  };

  const handlePrintPdf = () => {
    window.print();
  };

  const handlePaymentSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    const amt = parseFloat(payAmount);
    if (!amt || amt <= 0) return;
    onRecordPayment(customer.id, amt, selectedMonthKey, payNote.trim() || "Cash jama");
    setPayAmount("");
  };

  const now = new Date(todayISO);
  const prevMonthKey = `${
    now.getMonth() === 0 ? now.getFullYear() - 1 : now.getFullYear()
  }-${String(now.getMonth() === 0 ? 12 : now.getMonth()).padStart(2, "0")}`;

  return (
    <div className="space-y-6">
      {/* Selector Header */}
      <section className="no-print bg-white border border-slate-200 rounded-2xl p-5 flex flex-col sm:flex-row sm:items-center justify-between gap-4">
        <div className="flex flex-wrap items-center gap-3">
          <select
            value={customer.id}
            onChange={(e) => onSelectCustomer(e.target.value)}
            className="min-h-[44px] px-4 py-2 bg-slate-50 border border-slate-300 rounded-xl text-lg font-bold text-slate-900 cursor-pointer"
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
                  {dirTag} {c.name}
                </option>
              );
            })}
          </select>

          <select
            value={selectedMonthKey}
            onChange={(e) => setSelectedMonthKey(e.target.value)}
            className="min-h-[44px] px-4 py-2 bg-slate-50 border border-slate-300 rounded-xl text-sm font-semibold text-slate-800 cursor-pointer"
          >
            <option value={currentMonthKey}>{currentMonthKey} (Current)</option>
            <option value={prevMonthKey}>{prevMonthKey} (Previous)</option>
          </select>
        </div>

        <button
          type="button"
          onClick={handlePrintPdf}
          className="min-h-[44px] px-4 py-2 rounded-xl border border-slate-300 hover:bg-slate-50 text-slate-800 font-semibold text-sm flex items-center justify-center gap-2 cursor-pointer"
        >
          <Printer className="w-4 h-4" />
          <span>{t.savePdfBtn}</span>
        </button>
      </section>

      <div className="grid grid-cols-1 lg:grid-cols-12 gap-6 items-start">
        {/* Left: Printable Bill Receipt & WhatsApp Share */}
        <section className="lg:col-span-7 bg-white border border-slate-200 rounded-2xl p-6 md:p-8 space-y-6">
          <div className="flex items-start justify-between gap-4 border-b border-slate-200 pb-5">
            <div>
              <p className="text-xs font-semibold text-slate-500">
                {isIncoming
                  ? lang === "hi"
                    ? "दूधखाता AI · दूध आने का हिसाब (खरीद रसीद)"
                    : "DoodhKhata AI · Incoming Milk Statement (Purchase)"
                  : lang === "hi"
                  ? "दूधखाता AI · मासिक दूध बिल (बिक्री रसीद)"
                  : "DoodhKhata AI · Official Milk Statement"}
              </p>
              <h2 className="text-2xl font-bold text-slate-900 mt-1">
                {customer.name}
              </h2>
              <p className="text-sm text-slate-600 font-mono">
                Month: {selectedMonthKey}
                {adminPhone ? ` · ${adminName}: ${adminPhone}` : ""}
              </p>
            </div>
            <div className="text-right font-mono tabular-nums">
              <p className="text-xs text-slate-500 font-sans">
                {isIncoming
                  ? lang === "hi"
                    ? "देना बाकी"
                    : "Payable Due"
                  : lang === "hi"
                  ? "लेना बाकी"
                  : "Remaining Due"}
              </p>
              <p
                className={`text-3xl font-bold ${
                  bill.remainingBalance > 0 ? "text-red-700" : "text-emerald-700"
                }`}
              >
                ₹{bill.remainingBalance}
              </p>
            </div>
          </div>

          {/* Delivery Breakdown */}
          <div className="grid grid-cols-2 sm:grid-cols-4 gap-4 text-sm">
            <div>
              <p className="text-slate-500">Total Liters</p>
              <p className="text-xl font-bold font-mono tabular-nums text-slate-900">
                {bill.totalLiters} L
              </p>
            </div>
            <div>
              <p className="text-slate-500">Rate / Liter</p>
              <p className="text-xl font-bold font-mono tabular-nums text-slate-900">
                ₹{customer.ratePerLiter}
              </p>
            </div>
            <div>
              <p className="text-slate-500">Days Delivered</p>
              <p className="text-xl font-bold font-mono tabular-nums text-emerald-700">
                {bill.daysDelivered} days
              </p>
            </div>
            <div>
              <p className="text-slate-500">Days Missed (0L)</p>
              <p className="text-xl font-bold font-mono tabular-nums text-red-700">
                {bill.daysMissed} days
              </p>
            </div>
          </div>

          {/* Formula Table */}
          <div className="bg-slate-50 border border-slate-200 rounded-xl p-5 space-y-3 text-base">
            <div className="flex justify-between items-center">
              <span className="text-slate-700">
                Doodh Bill ({bill.totalLiters}L × ₹{customer.ratePerLiter})
              </span>
              <span className="font-mono tabular-nums font-semibold text-slate-900">
                ₹{bill.milkAmount}
              </span>
            </div>
            <div className="flex justify-between items-center">
              <span className="text-slate-700">
                Pichla Baaki (Previous Pending Balance)
              </span>
              <span className="font-mono tabular-nums font-semibold text-slate-900">
                + ₹{bill.previousBalance}
              </span>
            </div>
            <div className="flex justify-between items-center pt-3 border-t border-slate-200 font-bold text-lg text-slate-900">
              <span>Grand Total</span>
              <span className="font-mono tabular-nums">₹{bill.grossTotal}</span>
            </div>
            <div className="flex justify-between items-center text-emerald-700 font-semibold">
              <span>Jama Hua (Paid this month)</span>
              <span className="font-mono tabular-nums">- ₹{bill.paidAmount}</span>
            </div>
            <div className="flex justify-between items-center pt-3 border-t border-slate-300 font-bold text-xl">
              <span>Net Remaining (Carry Forward)</span>
              <span
                className={`font-mono tabular-nums ${
                  bill.remainingBalance > 0 ? "text-red-700" : "text-emerald-700"
                }`}
              >
                ₹{bill.remainingBalance}
              </span>
            </div>
          </div>

          {/* 1-Click WhatsApp Share Actions */}
          <div className="no-print flex flex-col sm:flex-row gap-3">
            <a
              href={whatsappUrl}
              target="_blank"
              rel="noopener noreferrer"
              className="flex-1 min-h-[52px] px-5 py-3 rounded-xl bg-emerald-700 hover:bg-emerald-600 text-white font-bold text-base flex items-center justify-center gap-2 transition-colors"
            >
              <Share2 className="w-5 h-5" />
              <span>{t.whatsappBtn}</span>
            </a>
            <button
              type="button"
              onClick={handleCopySummary}
              className="min-h-[52px] px-5 py-3 rounded-xl border border-slate-300 hover:bg-slate-50 text-slate-900 font-semibold text-sm flex items-center justify-center gap-2 cursor-pointer"
            >
              {copiedMsg ? (
                <>
                  <CheckCircle2 className="w-4 h-4 text-emerald-700" />
                  <span>Copied!</span>
                </>
              ) : (
                <>
                  <Copy className="w-4 h-4" />
                  <span>Copy Text</span>
                </>
              )}
            </button>
          </div>
        </section>

        {/* Right: Jama Karein / Paisa Diya (Record Payment) */}
        <section className="no-print lg:col-span-5 bg-white border border-slate-200 rounded-2xl p-6 space-y-5">
          <div>
            <h3 className="text-xl font-bold text-slate-900">
              {isIncoming
                ? lang === "hi"
                  ? "पैसे दिए (सप्लायर भुगतान)"
                  : "Paisa Diya (Record Supplier Payout)"
                : t.recordPaymentHeading}
            </h3>
            <p className="text-sm text-slate-600 mt-1">
              {isIncoming
                ? lang === "hi"
                  ? "सप्लायर को जो पैसा दिया वो लिखें। बाकी रकम अगले महीने जुड़ेगी।"
                  : "Supplier ko jo paisa diya wo darj karein. Baaki agle mahine carry forward hoga."
                : lang === "hi"
                ? "जो पैसा मिला वो दर्ज करें। बाकी रकम अगले महीने में जुड़ जाएगी।"
                : "Jo paisa mila wo darj karein. Baaki rakam agle mahine mein carry forward ho jayegi."}
            </p>
          </div>

          <form onSubmit={handlePaymentSubmit} className="space-y-4">
            <div>
              <label className="block text-sm font-semibold text-slate-700 mb-1.5">
                {lang === "hi" ? "रकम (₹ में)" : "Rakam (Amount in ₹)"}
              </label>
              <div className="relative">
                <IndianRupee className="w-5 h-5 text-slate-400 absolute left-3.5 top-1/2 -translate-y-1/2" />
                <input
                  type="number"
                  min="1"
                  required
                  value={payAmount}
                  onChange={(e) => setPayAmount(e.target.value)}
                  placeholder={String(bill.remainingBalance || 500)}
                  className="w-full min-h-[48px] pl-10 pr-4 py-2 border border-slate-300 rounded-xl font-mono text-lg font-bold text-slate-900 focus:outline-none focus:ring-2 focus:ring-blue-600"
                />
              </div>
              {bill.remainingBalance > 0 && (
                <div className="flex gap-2 mt-2">
                  <button
                    type="button"
                    onClick={() => setPayAmount(String(bill.remainingBalance))}
                    className="text-xs font-semibold px-3 py-1.5 rounded-lg bg-slate-100 hover:bg-slate-200 text-slate-800 cursor-pointer"
                  >
                    Full: ₹{bill.remainingBalance}
                  </button>
                  <button
                    type="button"
                    onClick={() =>
                      setPayAmount(String(Math.round(bill.remainingBalance / 2)))
                    }
                    className="text-xs font-semibold px-3 py-1.5 rounded-lg bg-slate-100 hover:bg-slate-200 text-slate-800 cursor-pointer"
                  >
                    Half: ₹{Math.round(bill.remainingBalance / 2)}
                  </button>
                </div>
              )}
            </div>

            <div>
              <label className="block text-sm font-semibold text-slate-700 mb-1.5">
                Payment Mode / Note
              </label>
              <input
                type="text"
                value={payNote}
                onChange={(e) => setPayNote(e.target.value)}
                placeholder="Cash / PhonePe / Google Pay"
                className="w-full min-h-[44px] px-3.5 py-2 border border-slate-300 rounded-xl text-sm text-slate-900"
              />
            </div>

            <button
              type="submit"
              className="w-full min-h-[52px] px-5 py-3 rounded-xl bg-blue-700 hover:bg-blue-600 text-white font-bold text-base cursor-pointer transition-colors"
            >
              {t.savePaymentBtn}
            </button>
          </form>

          {/* Payment History */}
          <div className="pt-4 border-t border-slate-200 space-y-3">
            <h4 className="text-sm font-bold text-slate-800">
              Payment History ({selectedMonthKey})
            </h4>
            {customerPayments.length === 0 ? (
              <p className="text-sm text-slate-500">
                Is mahine abhi koi payment jama nahi hui hai.
              </p>
            ) : (
              <ul className="divide-y divide-slate-100">
                {customerPayments.map((p) => (
                  <li
                    key={p.id}
                    className="py-2.5 flex items-center justify-between text-sm"
                  >
                    <div>
                      <p className="font-semibold text-slate-900">{p.note}</p>
                      <p className="text-xs text-slate-500 font-mono">
                        {formatDisplayDate(p.date)}
                      </p>
                    </div>
                    <span className="font-mono tabular-nums font-bold text-emerald-700">
                      + ₹{p.amount}
                    </span>
                  </li>
                ))}
              </ul>
            )}
          </div>
        </section>
      </div>
    </div>
  );
};
