import {
  AdminProfile,
  AuditLogEntry,
  StaffAccount,
} from "../types/ledger";

const ADMIN_STORE_KEY = "doodhkhata_admin_store_v1";
const ADMIN_SESSION_KEY = "doodhkhata_admin_session_v1";

interface LocalAdminStore {
  adminId: string;
  phoneDigits: string;
  profile: AdminProfile;
  staff: StaffAccount[];
  auditLogs: AuditLogEntry[];
}

interface LocalAdminSession {
  adminId: string;
  signedInAt: string;
}

const DEFAULT_PROFILE: AdminProfile = {
  adminName: "Dairy Admin",
  phone: "",
};

export function normalizePhoneDigits(phone: string): string {
  const digits = phone.replace(/\D/g, "");
  if (digits.length > 10 && digits.startsWith("91")) {
    return digits.slice(-10);
  }
  if (digits.length === 11 && digits.startsWith("0")) {
    return digits.slice(1);
  }
  return digits;
}

function readStore(): LocalAdminStore | null {
  try {
    const raw = localStorage.getItem(ADMIN_STORE_KEY);
    if (!raw) return null;
    const parsed = JSON.parse(raw) as Partial<LocalAdminStore>;
    if (
      !parsed ||
      typeof parsed.adminId !== "string" ||
      typeof parsed.phoneDigits !== "string" ||
      !parsed.profile
    ) {
      return null;
    }
    return {
      adminId: parsed.adminId,
      phoneDigits: parsed.phoneDigits,
      profile: {
        adminName: parsed.profile.adminName || "Dairy Admin",
        phone: parsed.profile.phone || "",
      },
      staff: Array.isArray(parsed.staff) ? parsed.staff : [],
      auditLogs: Array.isArray(parsed.auditLogs) ? parsed.auditLogs : [],
    };
  } catch {
    return null;
  }
}

function writeStore(store: LocalAdminStore): void {
  try {
    localStorage.setItem(ADMIN_STORE_KEY, JSON.stringify(store));
  } catch {
    // Ignore storage quota issues
  }
}

function readSession(): LocalAdminSession | null {
  try {
    const raw = localStorage.getItem(ADMIN_SESSION_KEY);
    if (!raw) return null;
    const parsed = JSON.parse(raw) as Partial<LocalAdminSession>;
    if (!parsed || typeof parsed.adminId !== "string") return null;
    return {
      adminId: parsed.adminId,
      signedInAt: parsed.signedInAt || new Date().toISOString(),
    };
  } catch {
    return null;
  }
}

function writeSession(adminId: string): void {
  try {
    const session: LocalAdminSession = {
      adminId,
      signedInAt: new Date().toISOString(),
    };
    localStorage.setItem(ADMIN_SESSION_KEY, JSON.stringify(session));
  } catch {
    // Ignore storage quota issues
  }
}

function clearSession(): void {
  try {
    localStorage.removeItem(ADMIN_SESSION_KEY);
  } catch {
    // Ignore storage issues
  }
}

function createAuditEntry(
  actor: string,
  action: string,
  detail: string
): AuditLogEntry {
  return {
    id: `audit_${Date.now()}_${Math.random().toString(36).slice(2, 7)}`,
    timestamp: new Date().toISOString(),
    actor,
    action,
    detail,
  };
}

export function getAdminAuthStatus(): {
  mode: "unclaimed" | "claimed";
  adminName: string;
  adminId: string;
  profile: AdminProfile;
  staff: StaffAccount[];
  auditLogs: AuditLogEntry[];
} {
  const store = readStore();
  if (!store) {
    return {
      mode: "unclaimed",
      adminName: DEFAULT_PROFILE.adminName,
      adminId: "admin",
      profile: DEFAULT_PROFILE,
      staff: [],
      auditLogs: [],
    };
  }

  return {
    mode: "claimed",
    adminName: store.profile.adminName,
    adminId: store.adminId,
    profile: store.profile,
    staff: store.staff,
    auditLogs: store.auditLogs,
  };
}

export function getActiveAdminSession(): {
  adminId: string;
  profile: AdminProfile;
  staff: StaffAccount[];
  auditLogs: AuditLogEntry[];
} | null {
  const store = readStore();
  const session = readSession();
  if (!store || !session) return null;
  if (session.adminId !== store.adminId) return null;

  return {
    adminId: store.adminId,
    profile: store.profile,
    staff: store.staff,
    auditLogs: store.auditLogs,
  };
}

export function claimLocalAdmin(input: {
  adminName: string;
  adminId: string;
  phone: string;
}): {
  adminId: string;
  profile: AdminProfile;
  staff: StaffAccount[];
  auditLogs: AuditLogEntry[];
} {
  const existing = readStore();
  if (existing) {
    throw new Error(
      "Admin account is already set up. Please sign in with your Admin ID and Phone Number."
    );
  }

  const normalizedId = input.adminId.trim().toLowerCase();
  if (normalizedId.length < 3) {
    throw new Error("Admin ID must be at least 3 characters long.");
  }

  const phoneStr = input.phone.trim().slice(0, 20);
  const phoneDigits = normalizePhoneDigits(phoneStr);
  if (phoneDigits.length < 6) {
    throw new Error("Please enter a valid Phone Number (at least 6 digits).");
  }

  const profile: AdminProfile = {
    adminName: input.adminName.trim().slice(0, 60) || "Dairy Admin",
    phone: phoneStr,
  };

  const store: LocalAdminStore = {
    adminId: normalizedId,
    phoneDigits,
    profile,
    staff: [],
    auditLogs: [
      createAuditEntry(
        profile.adminName,
        "Admin Account Setup",
        `Admin ID "${normalizedId}" linked with phone ${profile.phone}.`
      ),
    ],
  };

  writeStore(store);
  writeSession(normalizedId);

  return {
    adminId: store.adminId,
    profile: store.profile,
    staff: store.staff,
    auditLogs: store.auditLogs,
  };
}

export function loginLocalAdmin(input: {
  adminId: string;
  phone: string;
}): {
  adminId: string;
  profile: AdminProfile;
  staff: StaffAccount[];
  auditLogs: AuditLogEntry[];
} {
  const store = readStore();
  if (!store) {
    throw new Error(
      "Admin account is not set up yet. Please enter Admin Name, Admin ID, and Phone Number first."
    );
  }

  const normalizedId = input.adminId.trim().toLowerCase();
  const normalizedPhone = normalizePhoneDigits(input.phone);

  if (!normalizedId) {
    throw new Error("Please enter your Admin ID.");
  }
  if (!input.phone.trim()) {
    throw new Error("Please enter your Phone Number.");
  }
  if (normalizedId !== store.adminId || normalizedPhone !== store.phoneDigits) {
    throw new Error("Incorrect Admin ID or Phone Number.");
  }

  const nextLogs = [
    createAuditEntry(
      store.profile.adminName,
      "Admin Sign-In",
      `Signed in with Admin ID "${store.adminId}".`
    ),
    ...store.auditLogs.slice(0, 49),
  ];

  const updatedStore: LocalAdminStore = {
    ...store,
    auditLogs: nextLogs,
  };
  writeStore(updatedStore);
  writeSession(store.adminId);

  return {
    adminId: updatedStore.adminId,
    profile: updatedStore.profile,
    staff: updatedStore.staff,
    auditLogs: updatedStore.auditLogs,
  };
}

export function logoutLocalAdmin(): void {
  const store = readStore();
  if (store) {
    const updatedStore: LocalAdminStore = {
      ...store,
      auditLogs: [
        createAuditEntry(
          store.profile.adminName,
          "Admin Sign-Out",
          `Signed out from Admin ID "${store.adminId}".`
        ),
        ...store.auditLogs.slice(0, 49),
      ],
    };
    writeStore(updatedStore);
  }
  clearSession();
}

export function updateLocalAdminProfile(input: {
  adminName: string;
  phone: string;
  adminId?: string;
}): {
  adminId: string;
  profile: AdminProfile;
  auditLogs: AuditLogEntry[];
} {
  const store = readStore();
  if (!store) {
    throw new Error("Admin account not initialized.");
  }

  const nextPhoneStr = input.phone.trim().slice(0, 20);
  const nextPhoneDigits = normalizePhoneDigits(nextPhoneStr);
  if (nextPhoneDigits.length < 6) {
    throw new Error("Valid Phone Number is required (at least 6 digits).");
  }

  const nextAdminId =
    input.adminId && input.adminId.trim().length >= 3
      ? input.adminId.trim().toLowerCase()
      : store.adminId;

  const nextProfile: AdminProfile = {
    adminName: input.adminName.trim().slice(0, 60) || store.profile.adminName,
    phone: nextPhoneStr,
  };

  const nextLogs = [
    createAuditEntry(
      nextProfile.adminName,
      "Admin Details Updated",
      `${nextProfile.adminName} · ${nextProfile.phone}`
    ),
    ...store.auditLogs.slice(0, 49),
  ];

  const updatedStore: LocalAdminStore = {
    ...store,
    adminId: nextAdminId,
    phoneDigits: nextPhoneDigits,
    profile: nextProfile,
    auditLogs: nextLogs,
  };

  writeStore(updatedStore);
  writeSession(nextAdminId);

  return {
    adminId: updatedStore.adminId,
    profile: updatedStore.profile,
    auditLogs: updatedStore.auditLogs,
  };
}

export function addLocalStaff(input: {
  name: string;
  phone: string;
  routeName: string;
}): {
  staff: StaffAccount[];
  auditLogs: AuditLogEntry[];
} {
  const store = readStore();
  if (!store) return { staff: [], auditLogs: [] };

  const created: StaffAccount = {
    id: `staff_${Date.now()}`,
    name: input.name.trim().slice(0, 60),
    phone: input.phone.trim().slice(0, 20),
    routeName: input.routeName.trim().slice(0, 60) || "General Route",
    active: true,
  };

  const nextStaff = [created, ...store.staff];
  const nextLogs = [
    createAuditEntry(
      store.profile.adminName,
      "Staff Account Added",
      `${created.name} (${created.routeName})`
    ),
    ...store.auditLogs.slice(0, 49),
  ];

  writeStore({ ...store, staff: nextStaff, auditLogs: nextLogs });
  return { staff: nextStaff, auditLogs: nextLogs };
}

export function toggleLocalStaff(staffId: string): {
  staff: StaffAccount[];
  auditLogs: AuditLogEntry[];
} {
  const store = readStore();
  if (!store) return { staff: [], auditLogs: [] };

  const nextStaff = store.staff.map((s) =>
    s.id === staffId ? { ...s, active: !s.active } : s
  );
  const updated = nextStaff.find((s) => s.id === staffId);
  const nextLogs = updated
    ? [
        createAuditEntry(
          store.profile.adminName,
          "Staff Status Changed",
          `${updated.name} set to ${updated.active ? "Active" : "Inactive"}`
        ),
        ...store.auditLogs.slice(0, 49),
      ]
    : store.auditLogs;

  writeStore({ ...store, staff: nextStaff, auditLogs: nextLogs });
  return { staff: nextStaff, auditLogs: nextLogs };
}

export function editLocalStaff(input: {
  staffId: string;
  name: string;
  phone: string;
  routeName: string;
}): {
  staff: StaffAccount[];
  auditLogs: AuditLogEntry[];
} {
  const store = readStore();
  if (!store) return { staff: [], auditLogs: [] };

  const trimmedName = input.name.trim().slice(0, 60);
  const trimmedPhone = input.phone.trim().slice(0, 20);
  const trimmedRoute = input.routeName.trim().slice(0, 60);

  const nextStaff = store.staff.map((s) =>
    s.id === input.staffId
      ? {
          ...s,
          name: trimmedName || s.name,
          phone: trimmedPhone || s.phone,
          routeName: trimmedRoute || s.routeName,
        }
      : s
  );

  const nextLogs = [
    createAuditEntry(
      store.profile.adminName,
      "Staff Account Edited",
      `${trimmedName} updated`
    ),
    ...store.auditLogs.slice(0, 49),
  ];

  writeStore({ ...store, staff: nextStaff, auditLogs: nextLogs });
  return { staff: nextStaff, auditLogs: nextLogs };
}

export function deleteLocalStaff(staffId: string): {
  staff: StaffAccount[];
  auditLogs: AuditLogEntry[];
} {
  const store = readStore();
  if (!store) return { staff: [], auditLogs: [] };

  const target = store.staff.find((s) => s.id === staffId);
  const nextStaff = store.staff.filter((s) => s.id !== staffId);
  const nextLogs = target
    ? [
        createAuditEntry(
          store.profile.adminName,
          "Staff Account Removed",
          `${target.name} removed`
        ),
        ...store.auditLogs.slice(0, 49),
      ]
    : store.auditLogs;

  writeStore({ ...store, staff: nextStaff, auditLogs: nextLogs });
  return { staff: nextStaff, auditLogs: nextLogs };
}

export function appendLocalAuditLog(
  action: string,
  detail: string
): AuditLogEntry[] {
  const store = readStore();
  if (!store) return [];

  const nextLogs = [
    createAuditEntry(store.profile.adminName, action.trim(), detail.trim()),
    ...store.auditLogs.slice(0, 49),
  ];
  writeStore({ ...store, auditLogs: nextLogs });
  return nextLogs;
}
