import { Customer, DailyEntry, PaymentRecord } from "../types/ledger";
import { Language } from "./i18n";
import {
  buildLedgerContextForAI,
  computeWeekdayStats,
  getWeekdayName,
} from "./ledgerStore";

export interface ForecastOutput {
  recommendedLiters: number;
  weekdayAverage: number;
  morningSplitLiters: number;
  eveningSplitLiters: number;
  trendNote: string;
}

export interface SearchOutput {
  answer: string;
  matchedCustomerName?: string;
  exactFigure?: string;
}

function roundHalf(n: number): number {
  return Math.round(n * 2) / 2;
}

export function computeOfflineForecast(params: {
  todayDate: string;
  customers: Customer[];
  entries: DailyEntry[];
  lang: Language;
}): ForecastOutput {
  const { todayDate, customers, entries, lang } = params;
  const todayWeekday = getWeekdayName(todayDate);
  const weekdayStats = computeWeekdayStats(entries);
  const todayStat = weekdayStats.find((w) => w.weekday === todayWeekday);
  const weekdayAverage = todayStat?.averageLiters ?? 0;

  const activeCustomers = customers.filter(
    (c) => c.status === "active" && (c.direction ?? "outgoing") === "outgoing"
  );
  const allActive =
    activeCustomers.length > 0
      ? activeCustomers
      : customers.filter((c) => c.status === "active");

  let defaultMorning = 0;
  let defaultEvening = 0;
  for (const c of allActive) {
    defaultMorning += c.defaultMorningQty;
    defaultEvening += c.defaultEveningQty;
  }
  const activeDefaultTotal = Number((defaultMorning + defaultEvening).toFixed(2));
  const pausedCount = customers.filter((c) => c.status === "paused").length;

  let baseLiters = activeDefaultTotal;
  if (weekdayAverage > 0 && activeDefaultTotal > 0) {
    baseLiters = activeDefaultTotal * 0.7 + weekdayAverage * 0.3;
  } else if (weekdayAverage > 0) {
    baseLiters = weekdayAverage;
  }

  const buffered = baseLiters > 0 ? roundHalf(baseLiters * 1.03) : 0;
  const morningRatio =
    activeDefaultTotal > 0 ? defaultMorning / activeDefaultTotal : 0.65;
  const morningSplitLiters = roundHalf(buffered * morningRatio);
  const eveningSplitLiters = Number(
    Math.max(0, buffered - morningSplitLiters).toFixed(1)
  );

  const trendNote =
    lang === "hi"
      ? `${todayWeekday} के लिए ${allActive.length} चालू ग्राहकों (और ${pausedCount} छुट्टी पर) के हिसाब से ${buffered}L दूध साथ रखना सही रहेगा।`
      : `${todayWeekday} ke liye ${allActive.length} chalu grahakon (${pausedCount} chutti par) aur 30-din ke pattern ke hisab se ${buffered}L doodh rakhna sahi rahega.`;

  return {
    recommendedLiters: buffered,
    weekdayAverage,
    morningSplitLiters,
    eveningSplitLiters,
    trendNote,
  };
}

export function runOfflineNaturalLanguageSearch(params: {
  query: string;
  customers: Customer[];
  entries: DailyEntry[];
  payments: PaymentRecord[];
  currentMonthKey: string;
  lang: Language;
}): SearchOutput {
  const { query, customers, entries, payments, currentMonthKey, lang } = params;
  const q = query.trim().toLowerCase();

  if (customers.length === 0) {
    return {
      answer:
        lang === "hi"
          ? "अभी खाते में कोई ग्राहक नहीं जुड़ा है। पहले ग्राहक जोड़ें।"
          : "Abhi khate mein koi grahak nahi juda hai. Pehle grahak jodein.",
    };
  }

  const context = buildLedgerContextForAI(
    customers,
    entries,
    payments,
    currentMonthKey
  );

  // Try matching a specific customer/supplier by name or name token
  const matched = context.find((item) => {
    const nameLower = item.name.toLowerCase();
    if (q.includes(nameLower)) return true;
    const tokens = nameLower.split(/\s+/).filter((t) => t.length >= 3);
    return tokens.some((tok) => q.includes(tok));
  });

  if (matched) {
    const asksPrevMonth =
      q.includes("pichle") ||
      q.includes("पिछले") ||
      q.includes("last month") ||
      q.includes("previous");
    const asksDue =
      q.includes("baaki") ||
      q.includes("baki") ||
      q.includes("बाकी") ||
      q.includes("due") ||
      q.includes("pending") ||
      q.includes("udhar");

    if (asksPrevMonth) {
      return {
        matchedCustomerName: matched.name,
        exactFigure: `₹${matched.previousMonth.pendingFromLastMonthRupees} Baaki · ${matched.previousMonth.totalLiters}L`,
        answer:
          lang === "hi"
            ? `${matched.name} का पिछले महीने (${matched.previousMonth.month}) में कुल ${matched.previousMonth.totalLiters} लीटर दूध (₹${matched.previousMonth.milkBillRupees}) हुआ था, जिसमें से ₹${matched.previousMonth.paidRupees} जमा हुए और पिछला बाकी ₹${matched.previousMonth.pendingFromLastMonthRupees} है।`
            : `${matched.name} ka pichle mahine (${matched.previousMonth.month}) mein ${matched.previousMonth.totalLiters}L doodh (₹${matched.previousMonth.milkBillRupees}) hua tha. Jama: ₹${matched.previousMonth.paidRupees}, aur pichla baaki ₹${matched.previousMonth.pendingFromLastMonthRupees} hai.`,
      };
    }

    if (asksDue) {
      return {
        matchedCustomerName: matched.name,
        exactFigure: `₹${matched.currentMonth.netRemainingDueRupees}`,
        answer:
          lang === "hi"
            ? `${matched.name} का इस महीने (${matched.currentMonth.month}) में कुल बिल ₹${matched.currentMonth.milkBillRupees} + पिछला बाकी ₹${matched.previousPendingCarriedForwardRupees} है। जमा ₹${matched.currentMonth.paidRupees} के बाद कुल बाकी ₹${matched.currentMonth.netRemainingDueRupees} है।`
            : `${matched.name} ka is mahine (${matched.currentMonth.month}) ka bill ₹${matched.currentMonth.milkBillRupees} + pichla baaki ₹${matched.previousPendingCarriedForwardRupees} hai. ₹${matched.currentMonth.paidRupees} jama ke baad kul baaki ₹${matched.currentMonth.netRemainingDueRupees} hai.`,
      };
    }

    return {
      matchedCustomerName: matched.name,
      exactFigure: `${matched.currentMonth.totalLiters}L · ₹${matched.currentMonth.netRemainingDueRupees} Baaki`,
      answer:
        lang === "hi"
          ? `${matched.name} (${matched.currentMonth.month}): कुल ${matched.currentMonth.totalLiters} लीटर दूध (${matched.currentMonth.daysDelivered} दिन), बिल ₹${matched.currentMonth.milkBillRupees}, जमा ₹${matched.currentMonth.paidRupees}, और नेट बाकी ₹${matched.currentMonth.netRemainingDueRupees} है।`
          : `${matched.name} (${matched.currentMonth.month}): Kul ${matched.currentMonth.totalLiters}L doodh (${matched.currentMonth.daysDelivered} din), bill ₹${matched.currentMonth.milkBillRupees}, jama ₹${matched.currentMonth.paidRupees}, aur net baaki ₹${matched.currentMonth.netRemainingDueRupees} hai.`,
    };
  }

  // Check for highest due / overall pending dues query
  const sortedByDue = [...context].sort(
    (a, b) =>
      b.currentMonth.netRemainingDueRupees - a.currentMonth.netRemainingDueRupees
  );
  const topDue = sortedByDue[0];
  const totalPending = context.reduce(
    (sum, c) => sum + c.currentMonth.netRemainingDueRupees,
    0
  );
  const totalLiters = Number(
    context
      .reduce((sum, c) => sum + c.currentMonth.totalLiters, 0)
      .toFixed(1)
  );

  if (
    q.includes("sabse") ||
    q.includes("zyada") ||
    q.includes("सबसे") ||
    q.includes("baaki") ||
    q.includes("baki") ||
    q.includes("due") ||
    q.includes("बाकी")
  ) {
    if (topDue && topDue.currentMonth.netRemainingDueRupees > 0) {
      return {
        matchedCustomerName: topDue.name,
        exactFigure: `₹${topDue.currentMonth.netRemainingDueRupees} (${topDue.name})`,
        answer:
          lang === "hi"
            ? `सबसे ज़्यादा बाकी ${topDue.name} पर ₹${topDue.currentMonth.netRemainingDueRupees} है। पूरे खाते में इस महीने कुल बाकी ₹${totalPending} है।`
            : `Sabse zyada baaki ${topDue.name} par ₹${topDue.currentMonth.netRemainingDueRupees} hai. Poore khate mein is mahine kul baaki ₹${totalPending} hai.`,
      };
    }
    return {
      exactFigure: "₹0",
      answer:
        lang === "hi"
          ? "अभी किसी भी ग्राहक या सप्लायर पर कोई बाकी रकम नहीं है।"
          : "Abhi kisi bhi grahak ya supplier par koi baaki rakam nahi hai.",
    };
  }

  return {
    exactFigure: `${totalLiters}L · ₹${totalPending} Baaki`,
    answer:
      lang === "hi"
        ? `इस महीने (${currentMonthKey}) ${context.length} खातों में कुल ${totalLiters} लीटर दूध दर्ज हुआ है और कुल बाकी ₹${totalPending} है। किसी खास ग्राहक का नाम लिखकर पूछें।`
        : `Is mahine (${currentMonthKey}) ${context.length} khaton mein kul ${totalLiters}L doodh darj hua hai aur kul baaki ₹${totalPending} hai. Kisi khaas grahak ka naam likhkar poochein.`,
  };
}
