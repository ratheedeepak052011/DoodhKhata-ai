import React, { useMemo, useState } from "react";
import {
  ArrowRight,
  Brain,
  Loader2,
  Search,
  TrendingUp,
} from "lucide-react";
import { Customer, DailyEntry, PaymentRecord } from "../types/ledger";
import { Language, STRINGS } from "../utils/i18n";
import {
  buildLedgerContextForAI,
  calculateCustomerMonthBill,
  computeWeekdayStats,
  getMonthKey,
  getWeekdayName,
} from "../utils/ledgerStore";
import {
  computeOfflineForecast,
  runOfflineNaturalLanguageSearch,
} from "../utils/localInsights";

interface EarningsInsightsScreenProps {
  lang?: Language;
  todayISO: string;
  customers: Customer[];
  entries: DailyEntry[];
  payments: PaymentRecord[];
  onOpenBilling: (customerId: string) => void;
}

interface ForecastResult {
  recommendedLiters: number;
  weekdayAverage: number;
  morningSplitLiters: number;
  eveningSplitLiters: number;
  trendNote: string;
}

interface SearchResult {
  answer: string;
  matchedCustomerName?: string;
  exactFigure?: string;
}

export const EarningsInsightsScreen: React.FC<EarningsInsightsScreenProps> = ({
  lang = "en",
  todayISO,
  customers,
  entries,
  payments,
  onOpenBilling,
}) => {
  const t = STRINGS[lang];
  const currentMonthKey = getMonthKey(todayISO);
  const [nlQuery, setNlQuery] = useState("");
  const [searchLoading, setSearchLoading] = useState(false);
  const [searchResult, setSearchResult] = useState<SearchResult | null>(null);
  const [searchError, setSearchError] = useState<string | null>(null);

  const [forecastLoading, setForecastLoading] = useState(false);
  const [forecastResult, setForecastResult] = useState<ForecastResult | null>(null);
  const [forecastError, setForecastError] = useState<string | null>(null);

  const bills = useMemo(() => {
    return customers.map((c) =>
      calculateCustomerMonthBill(
        c,
        entries,
        payments,
        currentMonthKey,
        c.status === "closed" ? c.closedAtDate : undefined
      )
    );
  }, [customers, entries, payments, currentMonthKey]);

  const totals = useMemo(() => {
    let soldLiters = 0;
    let totalBilling = 0;
    let cashCollected = 0;
    let pendingDues = 0;

    let incomingLiters = 0;
    let totalPurchase = 0;
    let supplierPaid = 0;
    let supplierPayable = 0;

    for (const b of bills) {
      if (b.customer.direction === "incoming") {
        incomingLiters += b.totalLiters;
        totalPurchase += b.milkAmount;
        supplierPaid += b.paidAmount;
        supplierPayable += b.remainingBalance;
      } else {
        soldLiters += b.totalLiters;
        totalBilling += b.milkAmount;
        cashCollected += b.paidAmount;
        pendingDues += b.remainingBalance;
      }
    }

    return {
      totalLiters: Number(soldLiters.toFixed(1)),
      totalBilling,
      cashCollected,
      pendingDues,
      incomingLiters: Number(incomingLiters.toFixed(1)),
      totalPurchase,
      supplierPaid,
      supplierPayable,
    };
  }, [bills]);

  const customersWithDues = useMemo(() => {
    return bills
      .filter((b) => b.remainingBalance > 0)
      .sort((a, b) => b.remainingBalance - a.remainingBalance);
  }, [bills]);

  const weekdayStats = useMemo(() => computeWeekdayStats(entries), [entries]);

  const handleRunForecast = async () => {
    setForecastLoading(true);
    setForecastError(null);

    try {
      if (typeof navigator !== "undefined" && navigator.onLine) {
        try {
          const activeDefaultTotal = customers
            .filter((c) => c.status === "active")
            .reduce((sum, c) => sum + c.defaultMorningQty + c.defaultEveningQty, 0);
          const pausedCount = customers.filter((c) => c.status === "paused").length;

          const res = await fetch("/api/gemini/forecast", {
            method: "POST",
            headers: { "Content-Type": "application/json" },
            body: JSON.stringify({
              todayDate: todayISO,
              todayWeekday: getWeekdayName(todayISO),
              weekdayStats,
              activeCustomerDefaultTotal: activeDefaultTotal,
              pausedCustomerCount: pausedCount,
            }),
          });
          const contentType = res.headers.get("content-type") || "";
          if (res.ok && contentType.includes("application/json")) {
            const data = await res.json();
            setForecastResult(data);
            return;
          }
        } catch {
          // Standalone/offline fallback below
        }
      }

      const localForecast = computeOfflineForecast({
        todayDate: todayISO,
        customers,
        entries,
        lang,
      });
      setForecastResult(localForecast);
    } catch (err) {
      setForecastError(
        err instanceof Error ? err.message : "Could not generate forecast."
      );
    } finally {
      setForecastLoading(false);
    }
  };

  const handleNlSearch = async (queryText?: string) => {
    const q = (queryText ?? nlQuery).trim();
    if (!q) return;
    if (queryText) setNlQuery(queryText);

    setSearchLoading(true);
    setSearchError(null);

    try {
      if (typeof navigator !== "undefined" && navigator.onLine) {
        try {
          const ledgerContext = buildLedgerContextForAI(
            customers,
            entries,
            payments,
            currentMonthKey
          );
          const res = await fetch("/api/gemini/search", {
            method: "POST",
            headers: { "Content-Type": "application/json" },
            body: JSON.stringify({ query: q, ledgerContext }),
          });
          const contentType = res.headers.get("content-type") || "";
          if (res.ok && contentType.includes("application/json")) {
            const data = await res.json();
            setSearchResult(data);
            return;
          }
        } catch {
          // Standalone/offline fallback below
        }
      }

      const localSearch = runOfflineNaturalLanguageSearch({
        query: q,
        customers,
        entries,
        payments,
        currentMonthKey,
        lang,
      });
      setSearchResult(localSearch);
    } catch (err) {
      setSearchError(
        err instanceof Error ? err.message : "Natural language search failed."
      );
    } finally {
      setSearchLoading(false);
    }
  };

  const quickQuestions = [
    "Ramesh ka pichle mahine ka kitna baaki hai?",
    "Sabse zyada baaki paisa kis par hai?",
    "Mahesh Patel ka is mahine kitna liter doodh hua?",
  ];

  return (
    <div className="space-y-6">
      {/* Monthly KPI Strip: Outgoing (Sales) + Incoming (Purchase) */}
      <section className="grid grid-cols-2 lg:grid-cols-4 gap-4">
        <div className="bg-white border border-slate-200 rounded-2xl p-5 space-y-1">
          <p className="text-xs font-semibold text-slate-500">
            {lang === "hi" ? "दूध आना (आवक)" : "Milk Incoming (Aana)"} ({currentMonthKey})
          </p>
          <p className="text-3xl font-bold font-mono tabular-nums text-emerald-700">
            +{totals.incomingLiters} L
          </p>
          <p className="text-xs text-slate-500 font-mono tabular-nums">
            {lang === "hi" ? "खरीद" : "Purchase"}: ₹{totals.totalPurchase.toLocaleString("en-IN")}
          </p>
        </div>

        <div className="bg-white border border-slate-200 rounded-2xl p-5 space-y-1">
          <p className="text-xs font-semibold text-slate-500">
            {t.totalMilkSold} ({currentMonthKey})
          </p>
          <p className="text-3xl font-bold font-mono tabular-nums text-slate-900">
            {totals.totalLiters} L
          </p>
          <p className="text-xs text-slate-500 font-mono tabular-nums">
            {t.totalBilling}: ₹{totals.totalBilling.toLocaleString("en-IN")}
          </p>
        </div>

        <div className="bg-white border border-slate-200 rounded-2xl p-5 space-y-1">
          <p className="text-xs font-semibold text-slate-500">
            {lang === "hi" ? "ग्राहकों से लेना बाकी" : "Customer Dues (Lena Hai)"}
          </p>
          <p className="text-3xl font-bold font-mono tabular-nums text-red-700">
            ₹{totals.pendingDues.toLocaleString("en-IN")}
          </p>
          <p className="text-xs text-slate-500 font-mono tabular-nums">
            {t.cashCollected}: ₹{totals.cashCollected.toLocaleString("en-IN")}
          </p>
        </div>

        <div className="bg-white border border-slate-200 rounded-2xl p-5 space-y-1">
          <p className="text-xs font-semibold text-slate-500">
            {lang === "hi" ? "सप्लायर को देना बाकी" : "Supplier Payable (Dena Hai)"}
          </p>
          <p className="text-3xl font-bold font-mono tabular-nums text-amber-700">
            ₹{totals.supplierPayable.toLocaleString("en-IN")}
          </p>
          <p className="text-xs text-slate-500 font-mono tabular-nums">
            {lang === "hi" ? "दिया गया" : "Paid"}: ₹{totals.supplierPaid.toLocaleString("en-IN")}
          </p>
        </div>
      </section>

      {/* AI Insights & Natural Language Search */}
      <div className="grid grid-cols-1 lg:grid-cols-12 gap-6">
        {/* Morning Demand Forecast (Gemini) */}
        <section className="lg:col-span-6 bg-white border border-slate-200 rounded-2xl p-6 space-y-4">
          <div className="flex items-start justify-between gap-4">
            <div className="space-y-1">
              <div className="flex items-center gap-2 text-blue-700 font-bold text-sm">
                <TrendingUp className="w-4 h-4" />
                <span>Gemini Morning Demand Forecast</span>
              </div>
              <h2 className="text-xl font-bold text-slate-900">
                {t.forecastHeading}
              </h2>
              <p className="text-sm text-slate-600">
                {lang === "hi"
                  ? "पिछले 30 दिनों के पैटर्न के आधार पर आज के दूध का अनुमान।"
                  : `Analyzes your last 30 days of ${getWeekdayName(todayISO)} patterns and active customers.`}
              </p>
            </div>
          </div>

          {/* 30-Day Weekday Bar Strip */}
          <div className="grid grid-cols-7 gap-2 pt-2">
            {weekdayStats.map((w) => {
              const isTodayWd = w.weekday === getWeekdayName(todayISO);
              return (
                <div
                  key={w.weekday}
                  className={`p-2.5 rounded-xl border text-center ${
                    isTodayWd
                      ? "bg-blue-50 border-blue-300"
                      : "bg-slate-50 border-slate-200"
                  }`}
                >
                  <p className="text-[11px] font-semibold text-slate-600">
                    {w.weekday.slice(0, 3)}
                  </p>
                  <p className="text-sm font-bold font-mono tabular-nums text-slate-900 mt-1">
                    {w.averageLiters}L
                  </p>
                </div>
              );
            })}
          </div>

          <button
            type="button"
            disabled={forecastLoading}
            onClick={handleRunForecast}
            className="w-full min-h-[48px] px-5 py-3 rounded-xl bg-blue-700 hover:bg-blue-600 disabled:opacity-60 text-white font-bold text-sm flex items-center justify-center gap-2 cursor-pointer"
          >
            {forecastLoading ? (
              <>
                <Loader2 className="w-4 h-4 animate-spin" />
                <span>
                  {lang === "hi"
                    ? "पिछले 30 दिनों का हिसाब देख रहे हैं..."
                    : "Analyzing 30-day patterns..."}
                </span>
              </>
            ) : (
              <>
                <Brain className="w-4 h-4" />
                <span>{t.forecastBtn}</span>
              </>
            )}
          </button>

          {forecastError && (
            <div className="p-4 rounded-xl bg-red-50 border border-red-200 text-sm text-red-800">
              {forecastError}
            </div>
          )}

          {forecastResult && (
            <div className="p-4 rounded-xl bg-blue-50/70 border border-blue-200 space-y-2">
              <div className="flex flex-wrap items-baseline justify-between gap-2">
                <p className="text-sm font-semibold text-blue-900">
                  Suggested Quantity ({getWeekdayName(todayISO)}):
                </p>
                <p className="text-2xl font-bold font-mono tabular-nums text-blue-800">
                  {forecastResult.recommendedLiters} Liters
                </p>
              </div>
              <p className="text-xs font-mono text-blue-900/80">
                Subah: {forecastResult.morningSplitLiters}L · Shaam:{" "}
                {forecastResult.eveningSplitLiters}L · {getWeekdayName(todayISO)} avg:{" "}
                {forecastResult.weekdayAverage}L
              </p>
              <p className="text-sm text-slate-800 leading-relaxed">
                {forecastResult.trendNote}
              </p>
            </div>
          )}
        </section>

        {/* Natural Language Search Bar (Gemini) */}
        <section className="lg:col-span-6 bg-white border border-slate-200 rounded-2xl p-6 space-y-4">
          <div className="space-y-1">
            <div className="flex items-center gap-2 text-slate-700 font-bold text-sm">
              <Search className="w-4 h-4" />
              <span>Natural Language Hisab Search</span>
            </div>
            <h2 className="text-xl font-bold text-slate-900">
              {t.nlSearchHeading}
            </h2>
            <p className="text-sm text-slate-600">
              {lang === "hi"
                ? "अपने खाते से हिंदी, हिंग्लिश या अंग्रेज़ी में सटीक आंकड़े पूछें।"
                : "Ask in Hindi, Hinglish, or English to get exact figures from your ledger."}
            </p>
          </div>

          <form
            onSubmit={(e) => {
              e.preventDefault();
              handleNlSearch();
            }}
            className="flex gap-2"
          >
            <input
              type="text"
              value={nlQuery}
              onChange={(e) => setNlQuery(e.target.value)}
              placeholder={
                lang === "hi"
                  ? "रमेश का पिछले महीने का कितना बाकी है?"
                  : "Ramesh ka pichle mahine ka kitna baaki hai?"
              }
              className="flex-1 min-h-[48px] px-4 py-2 border border-slate-300 rounded-xl text-sm text-slate-900 focus:outline-none focus:ring-2 focus:ring-blue-600"
            />
            <button
              type="submit"
              disabled={searchLoading}
              className="min-h-[48px] px-5 py-2 rounded-xl bg-slate-900 hover:bg-slate-800 disabled:opacity-60 text-white font-bold text-sm whitespace-nowrap shrink-0 cursor-pointer"
            >
              {searchLoading
                ? lang === "hi"
                  ? "खोज रहे हैं..."
                  : "Searching..."
                : t.nlSearchBtn}
            </button>
          </form>

          <div className="flex flex-wrap gap-2">
            {quickQuestions.map((q) => (
              <button
                key={q}
                type="button"
                onClick={() => handleNlSearch(q)}
                className="text-xs font-medium px-3 py-1.5 rounded-lg bg-slate-100 hover:bg-slate-200 text-slate-700 text-left cursor-pointer"
              >
                {q}
              </button>
            ))}
          </div>

          {searchError && (
            <div className="p-4 rounded-xl bg-red-50 border border-red-200 text-sm text-red-800">
              {searchError}
            </div>
          )}

          {searchResult && (
            <div className="p-4 rounded-xl bg-slate-50 border border-slate-200 space-y-1.5">
              {searchResult.exactFigure && (
                <p className="text-lg font-bold font-mono tabular-nums text-blue-800">
                  {searchResult.exactFigure}
                </p>
              )}
              <p className="text-sm text-slate-900 leading-relaxed">
                {searchResult.answer}
              </p>
            </div>
          )}
        </section>
      </div>

      {/* Pending Dues Customer List */}
      <section className="bg-white border border-slate-200 rounded-2xl p-6 space-y-4">
        <div className="flex items-center justify-between">
          <h2 className="text-xl font-bold text-slate-900">
            {t.duesListHeading}
          </h2>
          <span className="text-sm font-mono tabular-nums text-slate-600">
            {customersWithDues.length} {lang === "hi" ? "ग्राहक" : "customers"}
          </span>
        </div>

        {customersWithDues.length === 0 ? (
          <p className="text-sm text-emerald-700 font-semibold py-4">
            {lang === "hi"
              ? "सभी ग्राहकों का हिसाब क्लियर है!"
              : "Sabhi grahakon ka hisab clear hai!"}
          </p>
        ) : (
          <div className="divide-y divide-slate-100">
            {customersWithDues.map((b) => (
              <div
                key={b.customer.id}
                className="py-3.5 flex flex-col sm:flex-row sm:items-center justify-between gap-3"
              >
                  <div>
                    <p className="text-base font-bold text-slate-900">
                      {b.customer.name}{" "}
                      <span className="text-xs font-semibold text-slate-500">
                        ·{" "}
                        {b.customer.direction === "incoming"
                          ? lang === "hi"
                            ? "दूध आना (देना बाकी)"
                            : "Doodh Aana (Dena Hai)"
                          : lang === "hi"
                          ? "दूध जाना (लेना बाकी)"
                          : "Doodh Jaana (Lena Hai)"}
                      </span>
                    </p>
                    <p className="text-xs text-slate-600 font-mono tabular-nums">
                      Month: {b.totalLiters}L (₹{b.milkAmount}) · Prev Baaki: ₹
                      {b.previousBalance} · Paid: ₹{b.paidAmount}
                    </p>
                  </div>

                <div className="flex items-center gap-4 shrink-0">
                  <span className="text-lg font-bold font-mono tabular-nums text-red-700">
                    ₹{b.remainingBalance} Due
                  </span>
                  <button
                    type="button"
                    onClick={() => onOpenBilling(b.customer.id)}
                    className="min-h-[40px] px-4 py-2 rounded-xl bg-slate-900 hover:bg-slate-800 text-white text-xs font-bold flex items-center gap-1.5 cursor-pointer"
                  >
                    <span>Bill / Jama</span>
                    <ArrowRight className="w-3.5 h-3.5" />
                  </button>
                </div>
              </div>
            ))}
          </div>
        )}
      </section>
    </div>
  );
};
