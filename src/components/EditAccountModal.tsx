import React, { useState } from "react";
import { Check, Trash2, X } from "lucide-react";
import { Customer, PartyDirection } from "../types/ledger";
import { Language, STRINGS } from "../utils/i18n";

interface EditAccountModalProps {
  customer: Customer;
  lang: Language;
  onClose: () => void;
  onSave: (
    customerId: string,
    updates: Partial<Omit<Customer, "id" | "createdAt">>
  ) => void;
  onDelete: (customerId: string) => void;
}

export const EditAccountModal: React.FC<EditAccountModalProps> = ({
  customer,
  lang,
  onClose,
  onSave,
  onDelete,
}) => {
  const t = STRINGS[lang];
  const [direction, setDirection] = useState<PartyDirection>(
    customer.direction ?? "outgoing"
  );
  const [name, setName] = useState(customer.name);
  const [rate, setRate] = useState(String(customer.ratePerLiter));
  const [morning, setMorning] = useState(String(customer.defaultMorningQty));
  const [evening, setEvening] = useState(String(customer.defaultEveningQty));
  const [prevBalance, setPrevBalance] = useState(
    String(customer.previousBalance)
  );
  const [confirmDelete, setConfirmDelete] = useState(false);

  const handleSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    if (!name.trim()) return;
    onSave(customer.id, {
      name: name.trim(),
      direction,
      ratePerLiter: Math.max(1, parseFloat(rate) || customer.ratePerLiter),
      defaultMorningQty: Math.max(0, parseFloat(morning) || 0),
      defaultEveningQty: Math.max(0, parseFloat(evening) || 0),
      previousBalance: Math.max(0, parseFloat(prevBalance) || 0),
    });
    onClose();
  };

  return (
    <div
      className="fixed inset-0 z-50 bg-slate-950/60 backdrop-blur-xs flex items-center justify-center p-4"
      role="dialog"
      aria-modal="true"
    >
      <form
        onSubmit={handleSubmit}
        className="bg-white rounded-2xl border border-slate-200 max-w-lg w-full p-6 space-y-4 shadow-xl"
      >
        <div className="flex items-center justify-between">
          <h3 className="text-xl font-bold text-slate-900">
            {lang === "hi"
              ? "खाता एडिट करें (Edit Account)"
              : "Edit Account Details"}
          </h3>
          <button
            type="button"
            onClick={onClose}
            className="min-h-[40px] min-w-[40px] flex items-center justify-center rounded-lg hover:bg-slate-100 text-slate-600 cursor-pointer"
          >
            <X className="w-5 h-5" />
          </button>
        </div>

        {/* Direction Switch */}
        <div className="grid grid-cols-2 gap-2 p-1 bg-slate-100 rounded-xl">
          <button
            type="button"
            onClick={() => setDirection("outgoing")}
            className={`min-h-[40px] px-3 py-1.5 rounded-lg text-xs font-bold transition-colors cursor-pointer ${
              direction === "outgoing"
                ? "bg-white text-slate-900 shadow-xs"
                : "text-slate-600 hover:text-slate-900"
            }`}
          >
            {t.outgoingTab}
          </button>
          <button
            type="button"
            onClick={() => setDirection("incoming")}
            className={`min-h-[40px] px-3 py-1.5 rounded-lg text-xs font-bold transition-colors cursor-pointer ${
              direction === "incoming"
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
              {direction === "incoming"
                ? lang === "hi"
                  ? "दूध देने वाले का नाम"
                  : "Supplier Name"
                : lang === "hi"
                ? "ग्राहक का नाम"
                : "Customer Name"}
            </label>
            <input
              type="text"
              required
              value={name}
              onChange={(e) => setName(e.target.value)}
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
              value={rate}
              onChange={(e) => setRate(e.target.value)}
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
              value={morning}
              onChange={(e) => setMorning(e.target.value)}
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
              value={evening}
              onChange={(e) => setEvening(e.target.value)}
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
              value={prevBalance}
              onChange={(e) => setPrevBalance(e.target.value)}
              className="w-full min-h-[44px] px-3.5 py-2 border border-slate-300 rounded-xl text-base font-mono"
            />
          </div>
        </div>

        {/* Delete & Action Footer */}
        <div className="pt-2 border-t border-slate-100 flex flex-wrap items-center justify-between gap-3">
          {!confirmDelete ? (
            <button
              type="button"
              onClick={() => setConfirmDelete(true)}
              className="min-h-[44px] px-3.5 py-2 rounded-xl border border-red-200 bg-red-50 hover:bg-red-100 text-red-700 text-sm font-semibold inline-flex items-center gap-1.5 cursor-pointer"
            >
              <Trash2 className="w-4 h-4" />
              <span>{lang === "hi" ? "खाता हटाएं" : "Delete"}</span>
            </button>
          ) : (
            <div className="flex items-center gap-2">
              <button
                type="button"
                onClick={() => {
                  onDelete(customer.id);
                  onClose();
                }}
                className="min-h-[40px] px-3 py-1.5 rounded-xl bg-red-700 hover:bg-red-600 text-white text-xs font-bold cursor-pointer"
              >
                {lang === "hi" ? "पक्का हटाएं?" : "Confirm Delete"}
              </button>
              <button
                type="button"
                onClick={() => setConfirmDelete(false)}
                className="min-h-[40px] px-3 py-1.5 rounded-xl border border-slate-300 text-slate-700 text-xs font-semibold cursor-pointer"
              >
                {lang === "hi" ? "नहीं" : "No"}
              </button>
            </div>
          )}

          <div className="flex items-center gap-2.5 ml-auto">
            <button
              type="button"
              onClick={onClose}
              className="min-h-[44px] px-4 py-2 rounded-xl border border-slate-300 font-semibold text-slate-700 cursor-pointer"
            >
              {lang === "hi" ? "रद्द करें" : "Cancel"}
            </button>
            <button
              type="submit"
              className="min-h-[44px] px-5 py-2 rounded-xl bg-blue-700 hover:bg-blue-600 text-white font-semibold inline-flex items-center gap-1.5 cursor-pointer"
            >
              <Check className="w-4 h-4" />
              <span>{lang === "hi" ? "सेव करें" : "Save Changes"}</span>
            </button>
          </div>
        </div>
      </form>
    </div>
  );
};
