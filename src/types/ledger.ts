export type CustomerStatus = "active" | "paused" | "closed";
export type PartyDirection = "outgoing" | "incoming";

export interface Customer {
  id: string;
  name: string;
  phone?: string;
  direction?: PartyDirection;
  ratePerLiter: number;
  defaultMorningQty: number;
  defaultEveningQty: number;
  status: CustomerStatus;
  previousBalance: number;
  closedAtDate?: string;
  createdAt: string;
  assignedStaffId?: string;
}

export interface DailyEntry {
  id: string;
  customerId: string;
  date: string; // YYYY-MM-DD
  morningQty: number;
  eveningQty: number;
  updatedAt: string;
  synced: boolean;
}

export interface PaymentRecord {
  id: string;
  customerId: string;
  amount: number;
  date: string; // YYYY-MM-DD
  monthKey: string; // YYYY-MM
  note: string;
}

export interface CustomerMonthlyBill {
  customer: Customer;
  monthKey: string;
  totalLiters: number;
  morningLiters: number;
  eveningLiters: number;
  daysDelivered: number;
  daysMissed: number;
  milkAmount: number;
  previousBalance: number;
  grossTotal: number;
  paidAmount: number;
  remainingBalance: number;
}

export interface AdminProfile {
  adminName: string;
  phone: string;
}

export interface StaffAccount {
  id: string;
  name: string;
  phone: string;
  routeName: string;
  active: boolean;
}

export interface AuditLogEntry {
  id: string;
  timestamp: string;
  actor: string;
  action: string;
  detail: string;
}

export type AppScreen =
  | "daily"
  | "calendar"
  | "billing"
  | "insights"
  | "admin"
  | "flutter-code";
