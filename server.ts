import "dotenv/config";
import crypto from "crypto";
import express, { type NextFunction, type Request, type Response } from "express";
import path from "path";
import { fileURLToPath } from "url";
import { GoogleGenAI, Type } from "@google/genai";

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);

const PORT = 3000;

function getGeminiClient(): GoogleGenAI {
  const apiKey = process.env.GEMINI_API_KEY;
  if (!apiKey) {
    throw new Error(
      "GEMINI_API_KEY is missing. Please add your Gemini API key in Settings > Secrets."
    );
  }
  return new GoogleGenAI({
    apiKey,
    httpOptions: {
      headers: {
        "User-Agent": "aistudio-build",
      },
    },
  });
}

function formatGeminiError(err: unknown): { status: number; message: string } {
  const raw = err instanceof Error ? err.message : String(err);
  const lower = raw.toLowerCase();

  if (
    lower.includes("api_key_invalid") ||
    lower.includes("permission_denied") ||
    lower.includes("403")
  ) {
    return {
      status: 403,
      message:
        "Gemini API key is invalid or lacks permission. Please verify your key in Settings > Secrets.",
    };
  }
  if (
    lower.includes("resource_exhausted") ||
    lower.includes("429") ||
    lower.includes("quota")
  ) {
    return {
      status: 429,
      message:
        "Quota exhausted or billing required. Please verify your Gemini API key in Settings > Secrets.",
    };
  }
  if (lower.includes("not_found") || lower.includes("404")) {
    return {
      status: 404,
      message: `Requested Gemini model was not found: ${raw}`,
    };
  }
  return { status: 500, message: raw || "Unexpected Gemini API error." };
}

const app = express();
app.use(express.json({ limit: "10mb" }));

const SESSION_SIGNING_KEY =
  process.env.SESSION_SECRET || crypto.randomBytes(32).toString("hex");

interface AdminCredentialStore {
  adminId: string;
  phoneDigits: string;
}

interface AdminProfileState {
  adminName: string;
  phone: string;
}

interface StaffAccountState {
  id: string;
  name: string;
  phone: string;
  routeName: string;
  active: boolean;
}

interface AuditLogState {
  id: string;
  timestamp: string;
  actor: string;
  action: string;
  detail: string;
}

let claimedCredential: AdminCredentialStore | null = null;
const revokedTokenIds = new Set<string>();

let adminProfile: AdminProfileState = {
  adminName: "Dairy Admin",
  phone: "9811001122",
};

let staffAccounts: StaffAccountState[] = [
  {
    id: "staff_raju",
    name: "Raju Dudhiya",
    phone: "9811223344",
    routeName: "Morning Sector 12",
    active: true,
  },
  {
    id: "staff_mohan",
    name: "Mohan Yadav",
    phone: "9871445566",
    routeName: "Evening Patel Nagar",
    active: true,
  },
];

let auditLogs: AuditLogState[] = [
  {
    id: "audit_init",
    timestamp: new Date().toISOString(),
    actor: "System",
    action: "Ledger Initialized",
    detail: "Offline-first SQLite / local ledger and Admin governance ready.",
  },
];

function normalizePhoneDigits(phone: string): string {
  const digits = phone.replace(/\D/g, "");
  // Handle optional +91 / 0 prefix cleanly for Indian numbers while preserving full shorter numbers
  if (digits.length > 10 && digits.startsWith("91")) {
    return digits.slice(-10);
  }
  if (digits.length === 11 && digits.startsWith("0")) {
    return digits.slice(1);
  }
  return digits;
}

function getAdminAuthMode(): "env" | "claimed" | "unclaimed" {
  const envId = process.env.ADMIN_ID?.trim();
  const envPhone = process.env.ADMIN_PHONE?.trim();
  if (envId && envPhone) return "env";
  if (claimedCredential) return "claimed";
  return "unclaimed";
}

function getActiveAdminId(): string | null {
  const envId = process.env.ADMIN_ID?.trim();
  const envPhone = process.env.ADMIN_PHONE?.trim();
  if (envId && envPhone) return envId.toLowerCase();
  return claimedCredential?.adminId ?? null;
}

function verifyAdminIdAndPhone(adminIdInput: string, phoneInput: string): boolean {
  const normalizedId = adminIdInput.trim().toLowerCase();
  const normalizedPhone = normalizePhoneDigits(phoneInput);
  if (!normalizedId || normalizedPhone.length < 6) return false;

  const envId = process.env.ADMIN_ID?.trim().toLowerCase();
  const envPhone = process.env.ADMIN_PHONE?.trim();

  if (envId && envPhone) {
    const expectedPhone = normalizePhoneDigits(envPhone);
    const idA = crypto.createHash("sha256").update(normalizedId).digest();
    const idB = crypto.createHash("sha256").update(envId).digest();
    const phA = crypto.createHash("sha256").update(normalizedPhone).digest();
    const phB = crypto.createHash("sha256").update(expectedPhone).digest();
    return crypto.timingSafeEqual(idA, idB) && crypto.timingSafeEqual(phA, phB);
  }

  if (!claimedCredential) return false;
  const idA = crypto.createHash("sha256").update(normalizedId).digest();
  const idB = crypto
    .createHash("sha256")
    .update(claimedCredential.adminId)
    .digest();
  const phA = crypto.createHash("sha256").update(normalizedPhone).digest();
  const phB = crypto
    .createHash("sha256")
    .update(claimedCredential.phoneDigits)
    .digest();
  return crypto.timingSafeEqual(idA, idB) && crypto.timingSafeEqual(phA, phB);
}

function signAdminToken(adminId: string): string {
  const jti = crypto.randomBytes(16).toString("hex");
  const exp = Date.now() + 8 * 60 * 60 * 1000; // 8 hours
  const payload = Buffer.from(
    JSON.stringify({ role: "admin", adminId, jti, exp }),
    "utf8"
  ).toString("base64url");
  const sig = crypto
    .createHmac("sha256", SESSION_SIGNING_KEY)
    .update(payload)
    .digest("base64url");
  return `${payload}.${sig}`;
}

function verifyAdminToken(token: string): { jti: string } | null {
  const parts = token.split(".");
  if (parts.length !== 2) return null;
  const [payloadB64, sigB64] = parts;
  const expectedSig = crypto
    .createHmac("sha256", SESSION_SIGNING_KEY)
    .update(payloadB64)
    .digest("base64url");
  const a = Buffer.from(sigB64);
  const b = Buffer.from(expectedSig);
  if (a.length !== b.length || !crypto.timingSafeEqual(a, b)) return null;

  try {
    const parsed = JSON.parse(
      Buffer.from(payloadB64, "base64url").toString("utf8")
    ) as { role?: string; jti?: string; exp?: number };
    if (
      parsed.role !== "admin" ||
      !parsed.jti ||
      typeof parsed.exp !== "number" ||
      parsed.exp < Date.now() ||
      revokedTokenIds.has(parsed.jti)
    ) {
      return null;
    }
    return { jti: parsed.jti };
  } catch {
    return null;
  }
}

function requireAdminAuth(req: Request, res: Response, next: NextFunction) {
  const authHeader = req.headers.authorization || "";
  const token = authHeader.startsWith("Bearer ") ? authHeader.slice(7).trim() : "";
  if (!token) {
    res.status(401).json({ error: "Admin sign-in required." });
    return;
  }
  const verified = verifyAdminToken(token);
  if (!verified) {
    res.status(401).json({ error: "Admin session expired or invalid." });
    return;
  }
  (req as Request & { adminJti?: string }).adminJti = verified.jti;
  next();
}

function appendAudit(actor: string, action: string, detail: string) {
  auditLogs = [
    {
      id: `audit_${Date.now()}_${crypto.randomBytes(3).toString("hex")}`,
      timestamp: new Date().toISOString(),
      actor,
      action,
      detail,
    },
    ...auditLogs.slice(0, 49),
  ];
}

app.get("/api/health", (_req, res) => {
  res.json({ ok: true });
});

// Admin Account Authentication & Governance Routes (Admin ID + Phone Number, No Password)
app.get("/api/admin/status", (_req, res) => {
  const mode = getAdminAuthMode();
  res.json({
    mode,
    adminName: adminProfile.adminName,
  });
});

app.post("/api/admin/claim", (req, res) => {
  if (getAdminAuthMode() !== "unclaimed") {
    res.status(409).json({
      error: "Admin account is already set up. Please sign in with your Admin ID and Phone Number.",
    });
    return;
  }

  const { adminName, phone, adminId } = req.body ?? {};
  if (typeof adminId !== "string" || adminId.trim().length < 3) {
    res.status(400).json({
      error: "Admin ID must be at least 3 characters long.",
    });
    return;
  }
  const phoneStr = typeof phone === "string" ? phone.trim() : "";
  const phoneDigits = normalizePhoneDigits(phoneStr);
  if (phoneDigits.length < 6) {
    res.status(400).json({
      error: "Please enter a valid Phone Number (at least 6 digits).",
    });
    return;
  }

  claimedCredential = {
    adminId: adminId.trim().toLowerCase(),
    phoneDigits,
  };
  adminProfile = {
    adminName:
      typeof adminName === "string" && adminName.trim()
        ? adminName.trim().slice(0, 60)
        : adminProfile.adminName,
    phone: phoneStr.slice(0, 20),
  };

  const token = signAdminToken(claimedCredential.adminId);
  appendAudit(
    adminProfile.adminName,
    "Admin Account Setup",
    `Admin ID "${claimedCredential.adminId}" linked with phone ${adminProfile.phone}.`
  );

  res.json({
    token,
    adminId: claimedCredential.adminId,
    profile: adminProfile,
    staff: staffAccounts,
    auditLogs,
  });
});

app.post("/api/admin/login", (req, res) => {
  const mode = getAdminAuthMode();
  if (mode === "unclaimed") {
    res.status(400).json({
      error: "Admin account is not set up yet. Please enter Admin Name, Admin ID, and Phone Number first.",
    });
    return;
  }

  const { adminId, phone } = req.body ?? {};
  if (typeof adminId !== "string" || !adminId.trim()) {
    res.status(400).json({ error: "Please enter your Admin ID." });
    return;
  }
  if (typeof phone !== "string" || !phone.trim()) {
    res.status(400).json({ error: "Please enter your Phone Number." });
    return;
  }

  if (!verifyAdminIdAndPhone(adminId, phone)) {
    res.status(401).json({ error: "Incorrect Admin ID or Phone Number." });
    return;
  }

  const activeId = getActiveAdminId() ?? adminId.trim().toLowerCase();
  const token = signAdminToken(activeId);
  appendAudit(
    adminProfile.adminName,
    "Admin Sign-In",
    `Signed in with Admin ID "${activeId}".`
  );
  res.json({
    token,
    adminId: activeId,
    profile: adminProfile,
    staff: staffAccounts,
    auditLogs,
  });
});

app.post("/api/admin/logout", requireAdminAuth, (req, res) => {
  const jti = (req as Request & { adminJti?: string }).adminJti;
  if (jti) revokedTokenIds.add(jti);
  res.json({ ok: true });
});

app.get("/api/admin/state", requireAdminAuth, (_req, res) => {
  res.json({
    mode: getAdminAuthMode(),
    adminId: getActiveAdminId(),
    profile: adminProfile,
    staff: staffAccounts,
    auditLogs,
  });
});

app.post("/api/admin/profile", requireAdminAuth, (req, res) => {
  const { adminName, phone, adminId } = req.body ?? {};
  const nextPhoneStr =
    typeof phone === "string" && phone.trim()
      ? phone.trim().slice(0, 20)
      : adminProfile.phone;
  const nextPhoneDigits = normalizePhoneDigits(nextPhoneStr);
  if (nextPhoneDigits.length < 6) {
    res.status(400).json({ error: "Valid Phone Number is required." });
    return;
  }

  adminProfile = {
    adminName:
      typeof adminName === "string" && adminName.trim()
        ? adminName.trim().slice(0, 60)
        : adminProfile.adminName,
    phone: nextPhoneStr,
  };

  if (getAdminAuthMode() === "claimed" && claimedCredential) {
    claimedCredential = {
      adminId:
        typeof adminId === "string" && adminId.trim().length >= 3
          ? adminId.trim().toLowerCase()
          : claimedCredential.adminId,
      phoneDigits: nextPhoneDigits,
    };
  }

  appendAudit(
    adminProfile.adminName,
    "Admin Details Updated",
    `${adminProfile.adminName} · ${adminProfile.phone}`
  );
  res.json({
    adminId: getActiveAdminId(),
    profile: adminProfile,
    auditLogs,
  });
});

app.post("/api/admin/staff", requireAdminAuth, (req, res) => {
  const { action, name, phone, routeName, staffId } = req.body ?? {};
  if (action === "add") {
    if (
      typeof name !== "string" ||
      !name.trim() ||
      typeof phone !== "string" ||
      !phone.trim()
    ) {
      res.status(400).json({ error: "Staff name and phone are required." });
      return;
    }
    const created: StaffAccountState = {
      id: `staff_${Date.now()}`,
      name: name.trim().slice(0, 60),
      phone: phone.trim().slice(0, 20),
      routeName:
        typeof routeName === "string" && routeName.trim()
          ? routeName.trim().slice(0, 60)
          : "General Route",
      active: true,
    };
    staffAccounts = [created, ...staffAccounts];
    appendAudit(
      adminProfile.adminName,
      "Staff Account Added",
      `${created.name} (${created.routeName})`
    );
    res.json({ staff: staffAccounts, auditLogs });
    return;
  }

  if (action === "toggle" && typeof staffId === "string") {
    staffAccounts = staffAccounts.map((s) =>
      s.id === staffId ? { ...s, active: !s.active } : s
    );
    const updated = staffAccounts.find((s) => s.id === staffId);
    if (updated) {
      appendAudit(
        adminProfile.adminName,
        "Staff Status Changed",
        `${updated.name} set to ${updated.active ? "Active" : "Inactive"}`
      );
    }
    res.json({ staff: staffAccounts, auditLogs });
    return;
  }

  if (action === "edit" && typeof staffId === "string") {
    if (
      typeof name !== "string" ||
      !name.trim() ||
      typeof phone !== "string" ||
      !phone.trim()
    ) {
      res.status(400).json({ error: "Staff name and phone are required." });
      return;
    }
    staffAccounts = staffAccounts.map((s) =>
      s.id === staffId
        ? {
            ...s,
            name: name.trim().slice(0, 60),
            phone: phone.trim().slice(0, 20),
            routeName:
              typeof routeName === "string" && routeName.trim()
                ? routeName.trim().slice(0, 60)
                : s.routeName,
          }
        : s
    );
    appendAudit(
      adminProfile.adminName,
      "Staff Account Edited",
      `${name.trim().slice(0, 60)} updated`
    );
    res.json({ staff: staffAccounts, auditLogs });
    return;
  }

  if (action === "delete" && typeof staffId === "string") {
    const target = staffAccounts.find((s) => s.id === staffId);
    staffAccounts = staffAccounts.filter((s) => s.id !== staffId);
    if (target) {
      appendAudit(
        adminProfile.adminName,
        "Staff Account Removed",
        `${target.name} removed`
      );
    }
    res.json({ staff: staffAccounts, auditLogs });
    return;
  }

  res.status(400).json({ error: "Invalid staff action." });
});

app.post("/api/admin/audit", requireAdminAuth, (req, res) => {
  const { action, detail } = req.body ?? {};
  if (typeof action === "string" && action.trim()) {
    appendAudit(
      adminProfile.adminName,
      action.trim().slice(0, 80),
      typeof detail === "string" ? detail.trim().slice(0, 200) : ""
    );
  }
  res.json({ auditLogs });
});

// 1. Gemini Morning Demand Forecast (past 30-day weekday patterns)
app.post("/api/gemini/forecast", async (req, res) => {
  try {
    const ai = getGeminiClient();
    const {
      todayDate,
      todayWeekday,
      weekdayStats,
      activeCustomerDefaultTotal,
      pausedCustomerCount,
    } = req.body ?? {};

    const prompt = `
You are an AI dairy operations advisor for an Indian milkman (dudhiya) using DoodhKhata AI.
Analyze the past 30-day delivery data and forecast how much milk to carry today.

Today: ${todayDate} (${todayWeekday})
Total daily default demand of currently active (non-paused, non-closed) customers: ${activeCustomerDefaultTotal} Liters
Currently paused (Chutti) customers: ${pausedCustomerCount}
Past 30-day weekday delivery breakdown:
${JSON.stringify(weekdayStats, null, 2)}

Provide:
1. recommendedLiters: practical number of liters to carry today (rounded to nearest 0.5 L, factoring active customers + weekday pattern + ~3% extra buffer if demand tends higher on ${todayWeekday}).
2. weekdayAverage: numeric average liters delivered on ${todayWeekday}s in the last 30 days.
3. trendNote: short plain Hinglish explanation (2 sentences max, friendly and clear for a dudhiya) explaining why this quantity is suggested.
4. morningSplitLiters: suggested Subah (morning) liters.
5. eveningSplitLiters: suggested Shaam (evening) liters.
`;

    const response = await ai.models.generateContent({
      model: "gemini-4-hydrogen",
      contents: prompt,
      config: {
        responseMimeType: "application/json",
        responseSchema: {
          type: Type.OBJECT,
          properties: {
            recommendedLiters: { type: Type.NUMBER },
            weekdayAverage: { type: Type.NUMBER },
            morningSplitLiters: { type: Type.NUMBER },
            eveningSplitLiters: { type: Type.NUMBER },
            trendNote: { type: Type.STRING },
          },
          required: [
            "recommendedLiters",
            "weekdayAverage",
            "morningSplitLiters",
            "eveningSplitLiters",
            "trendNote",
          ],
        },
      },
    });

    const parsed = JSON.parse((response.text ?? "{}").trim());
    res.json(parsed);
  } catch (err) {
    const formatted = formatGeminiError(err);
    res.status(formatted.status).json({ error: formatted.message });
  }
});

// 2. Gemini Natural Language Ledger Search
app.post("/api/gemini/search", async (req, res) => {
  try {
    const ai = getGeminiClient();
    const { query, ledgerContext } = req.body ?? {};

    if (!query || typeof query !== "string") {
      res.status(400).json({ error: "Query is required." });
      return;
    }

    const prompt = `
You are DoodhKhata AI Assistant. Answer the milkman's natural language question using ONLY the exact database figures provided below.
Never guess or invent numbers. Respond in clear, simple Hinglish (with exact ₹ amounts, liters, and dates). Keep the answer concise (2-4 sentences).

User Question: "${query}"

Database Snapshot (Customers, Current & Previous Month Totals, Payments, Pending Balances):
${JSON.stringify(ledgerContext, null, 2)}
`;

    const response = await ai.models.generateContent({
      model: "gemini-4-hydrogen",
      contents: prompt,
      config: {
        responseMimeType: "application/json",
        responseSchema: {
          type: Type.OBJECT,
          properties: {
            answer: { type: Type.STRING },
            matchedCustomerName: { type: Type.STRING },
            exactFigure: { type: Type.STRING },
          },
          required: ["answer"],
        },
      },
    });

    const parsed = JSON.parse((response.text ?? "{}").trim());
    res.json(parsed);
  } catch (err) {
    const formatted = formatGeminiError(err);
    res.status(formatted.status).json({ error: formatted.message });
  }
});

async function startServer() {
  if (process.env.NODE_ENV !== "production") {
    const { createServer: createViteServer } = await import("vite");
    const vite = await createViteServer({
      server: { middlewareMode: true },
      appType: "spa",
    });
    app.use(vite.middlewares);
  } else {
    const distPath = path.resolve(__dirname, "dist");
    app.use(express.static(distPath));
    app.get("*", (_req, res) => {
      res.sendFile(path.join(distPath, "index.html"));
    });
  }

  app.listen(PORT, "0.0.0.0", () => {
    console.log(`DoodhKhata AI server running on http://0.0.0.0:${PORT}`);
  });
}

startServer();
