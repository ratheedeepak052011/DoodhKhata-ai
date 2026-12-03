import {
  Customer,
  CustomerMonthlyBill,
  DailyEntry,
  PaymentRecord,
} from "../types/ledger";

const CUSTOMERS_KEY = "doodhkhata_customers_v2";
const ENTRIES_KEY = "doodhkhata_entries_v2";
const PAYMENTS_KEY = "doodhkhata_payments_v2";

export function formatDateISO(date: Date): string {
  const y = date.getFullYear();
  const m = String(date.getMonth() + 1).padStart(2, "0");
  const d = String(date.getDate()).padStart(2, "0");
  return `${y}-${m}-${d}`;
}

export function getMonthKey(dateStr: string): string {
  return dateStr.slice(0, 7);
}

export function getPrevMonthKey(monthKey: string): string {
  const [yStr, mStr] = monthKey.split("-");
  let y = Number(yStr);
  let m = Number(mStr) - 1;
  if (m === 0) {
    m = 12;
    y -= 1;
  }
  return `${y}-${String(m).padStart(2, "0")}`;
}

export function formatDisplayDate(dateStr: string): string {
  const [y, m, d] = dateStr.split("-").map(Number);
  const dt = new Date(y, m - 1, d);
  return dt.toLocaleDateString("en-IN", {
    day: "numeric",
    month: "short",
    year: "numeric",
  });
}

export function getWeekdayName(dateStr: string): string {
  const [y, m, d] = dateStr.split("-").map(Number);
  const dt = new Date(y, m - 1, d);
  return dt.toLocaleDateString("en-US", { weekday: "long" });
}

function createEmptyData(): {
  customers: Customer[];
  entries: DailyEntry[];
  payments: PaymentRecord[];
} {
  return {
    customers: [],
    entries: [],
    payments: [],
  };
}

export function loadLedgerState(): {
  customers: Customer[];
  entries: DailyEntry[];
  payments: PaymentRecord[];
} {
  try {
    const rawC = localStorage.getItem(CUSTOMERS_KEY);
    const rawE = localStorage.getItem(ENTRIES_KEY);
    const rawP = localStorage.getItem(PAYMENTS_KEY);

    if (rawC && rawE && rawP) {
      return {
        customers: JSON.parse(rawC) as Customer[],
        entries: JSON.parse(rawE) as DailyEntry[],
        payments: JSON.parse(rawP) as PaymentRecord[],
      };
    }
  } catch {
    // Fallback to empty ledger
  }

  const empty = createEmptyData();
  saveLedgerState(empty.customers, empty.entries, empty.payments);
  return empty;
}

export function saveLedgerState(
  customers: Customer[],
  entries: DailyEntry[],
  payments: PaymentRecord[]
): void {
  try {
    localStorage.setItem(CUSTOMERS_KEY, JSON.stringify(customers));
    localStorage.setItem(ENTRIES_KEY, JSON.stringify(entries));
    localStorage.setItem(PAYMENTS_KEY, JSON.stringify(payments));
  } catch {
    // Ignore storage quota issues
  }
}

export function resetSeedData(): {
  customers: Customer[];
  entries: DailyEntry[];
  payments: PaymentRecord[];
} {
  const empty = createEmptyData();
  saveLedgerState(empty.customers, empty.entries, empty.payments);
  return empty;
}

export function calculateCustomerMonthBill(
  customer: Customer,
  entries: DailyEntry[],
  payments: PaymentRecord[],
  monthKey: string,
  upToDate?: string
): CustomerMonthlyBill {
  const monthEntries = entries.filter((e) => {
    if (e.customerId !== customer.id) return false;
    if (!e.date.startsWith(monthKey)) return false;
    if (upToDate && e.date > upToDate) return false;
    return true;
  });

  let morningLiters = 0;
  let eveningLiters = 0;
  let daysDelivered = 0;
  let daysMissed = 0;

  for (const e of monthEntries) {
    morningLiters += e.morningQty;
    eveningLiters += e.eveningQty;
    if (e.morningQty + e.eveningQty > 0) {
      daysDelivered += 1;
    } else {
      daysMissed += 1;
    }
  }

  const totalLiters = Number((morningLiters + eveningLiters).toFixed(2));
  const milkAmount = Math.round(totalLiters * customer.ratePerLiter);
  const previousBalance = customer.previousBalance;
  const grossTotal = milkAmount + previousBalance;

  const paidAmount = payments
    .filter((p) => p.customerId === customer.id && p.monthKey === monthKey)
    .reduce((sum, p) => sum + p.amount, 0);

  const remainingBalance = Math.max(0, grossTotal - paidAmount);

  return {
    customer,
    monthKey,
    totalLiters,
    morningLiters: Number(morningLiters.toFixed(2)),
    eveningLiters: Number(eveningLiters.toFixed(2)),
    daysDelivered,
    daysMissed,
    milkAmount,
    previousBalance,
    grossTotal,
    paidAmount,
    remainingBalance,
  };
}

export function computeWeekdayStats(entries: DailyEntry[]): Array<{
  weekday: string;
  daysRecorded: number;
  totalLiters: number;
  averageLiters: number;
}> {
  const byDate = new Map<string, number>();
  for (const e of entries) {
    const prev = byDate.get(e.date) ?? 0;
    byDate.set(e.date, prev + e.morningQty + e.eveningQty);
  }

  const weekdayBuckets = new Map<string, number[]>();
  const sortedDates = Array.from(byDate.keys()).sort().slice(-30);

  for (const d of sortedDates) {
    const wd = getWeekdayName(d);
    const list = weekdayBuckets.get(wd) ?? [];
    list.push(byDate.get(d) ?? 0);
    weekdayBuckets.set(wd, list);
  }

  const order = [
    "Monday",
    "Tuesday",
    "Wednesday",
    "Thursday",
    "Friday",
    "Saturday",
    "Sunday",
  ];

  return order.map((wd) => {
    const vals = weekdayBuckets.get(wd) ?? [];
    const total = vals.reduce((a, b) => a + b, 0);
    return {
      weekday: wd,
      daysRecorded: vals.length,
      totalLiters: Number(total.toFixed(1)),
      averageLiters:
        vals.length > 0 ? Number((total / vals.length).toFixed(1)) : 0,
    };
  });
}

export function buildLedgerContextForAI(
  customers: Customer[],
  entries: DailyEntry[],
  payments: PaymentRecord[],
  currentMonthKey: string
) {
  const prevMonthKey = getPrevMonthKey(currentMonthKey);

  return customers.map((c) => {
    const currentBill = calculateCustomerMonthBill(
      c,
      entries,
      payments,
      currentMonthKey
    );

    const prevMonthEntries = entries.filter(
      (e) => e.customerId === c.id && e.date.startsWith(prevMonthKey)
    );
    const prevMonthLiters = prevMonthEntries.reduce(
      (sum, e) => sum + e.morningQty + e.eveningQty,
      0
    );
    const prevMonthMilkAmount = Math.round(prevMonthLiters * c.ratePerLiter);
    const prevMonthPaid = payments
      .filter((p) => p.customerId === c.id && p.monthKey === prevMonthKey)
      .reduce((sum, p) => sum + p.amount, 0);

    return {
      name: c.name,
      direction: c.direction === "incoming" ? "incoming_milk_supplier" : "outgoing_milk_customer",
      status: c.status,
      ratePerLiter: c.ratePerLiter,
      defaultDailyLiters: c.defaultMorningQty + c.defaultEveningQty,
      previousPendingCarriedForwardRupees: c.previousBalance,
      currentMonth: {
        month: currentMonthKey,
        totalLiters: currentBill.totalLiters,
        daysDelivered: currentBill.daysDelivered,
        daysMissed: currentBill.daysMissed,
        milkBillRupees: currentBill.milkAmount,
        paidRupees: currentBill.paidAmount,
        netRemainingDueRupees: currentBill.remainingBalance,
      },
      previousMonth: {
        month: prevMonthKey,
        totalLiters: Number(prevMonthLiters.toFixed(1)),
        milkBillRupees: prevMonthMilkAmount,
        paidRupees: prevMonthPaid,
        pendingFromLastMonthRupees: c.previousBalance,
      },
    };
  });
}
