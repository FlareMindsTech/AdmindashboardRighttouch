// Phase 2 QA Script: Auth, Token Handling, Rate Limit, and Admin API Access Matrix (Read-Only)
// Usage: QA_OWNER_ID=9898989898 QA_OWNER_PW=... node qa/phase2_auth_api_test.mjs
// Never prints secrets, passwords, or raw tokens.

const BASE = (process.env.QA_API_BASE || "https://13.206.118.180").replace(/\/+$/, "") + "/api";
const OWNER_ID = process.env.QA_OWNER_ID;
const OWNER_PW = process.env.QA_OWNER_PW;

if (!OWNER_ID || !OWNER_PW) {
  console.error("Missing QA_OWNER_ID or QA_OWNER_PW env vars");
  process.exit(2);
}

async function req(method, path, { token, body } = {}) {
  const headers = { "Content-Type": "application/json" };
  if (token) headers["Authorization"] = `Bearer ${token}`;
  const controller = new AbortController();
  const timer = setTimeout(() => controller.abort(), 12000);
  try {
    const res = await fetch(`${BASE}${path}`, {
      method,
      headers,
      body: body !== undefined ? JSON.stringify(body) : undefined,
      signal: controller.signal,
    });
    const text = await res.text();
    let json = null;
    try { json = JSON.parse(text); } catch {}
    const rateHeaders = {};
    for (const [k, v] of res.headers.entries()) {
      if (/rate|retry|limit|remain|reset/i.test(k)) rateHeaders[k] = v;
    }
    return { status: res.status, json, textLen: text.length, preview: text.slice(0, 180).replace(/\s+/g, " "), rateHeaders };
  } catch (err) {
    return { status: 0, error: err.message, preview: err.message, rateHeaders: {} };
  } finally {
    clearTimeout(timer);
  }
}

function decodeJwtPayload(jwt) {
  try {
    const parts = String(jwt).split(".");
    if (parts.length !== 3) return null;
    const payload = JSON.parse(Buffer.from(parts[1], "base64url").toString("utf8"));
    return {
      keys: Object.keys(payload),
      role: payload.role,
      iat: payload.iat,
      exp: payload.exp,
      ttlHours: payload.exp && payload.iat ? ((payload.exp - payload.iat) / 3600).toFixed(2) : null,
    };
  } catch {
    return null;
  }
}

function tamperJwt(jwt) {
  const parts = String(jwt).split(".");
  if (parts.length !== 3) return "invalid.jwt.token";
  const sig = parts[2];
  const flipped = (sig[0] === "A" ? "B" : "A") + sig.slice(1);
  return `${parts[0]}.${parts[1]}.${flipped}`;
}

async function main() {
  console.log("=== 1. INVALID LOGIN & PASSWORD HANDLING ===");
  const emptyLogin = await req("POST", "/user/login/owner", { body: {} });
  console.log("Empty login:", emptyLogin.status, emptyLogin.preview);

  const wrongPw = await req("POST", "/user/login/owner", {
    body: { identifier: OWNER_ID, password: "WrongPassword!999", role: "Owner" },
  });
  console.log("Wrong password:", wrongPw.status, wrongPw.preview, "rateHeaders:", wrongPw.rateHeaders);

  console.log("\n=== 2. RATE LIMIT CHECK ON DUMMY MOBILE (5 rapid attempts) ===");
  for (let i = 1; i <= 5; i++) {
    const r = await req("POST", "/user/login/owner", {
      body: { identifier: "9999900000", password: "BadPassword123", role: "Owner" },
    });
    console.log(`Attempt ${i}: status=${r.status}`, "rateHeaders=", JSON.stringify(r.rateHeaders), r.preview.slice(0, 100));
  }

  console.log("\n=== 3. VALID OWNER LOGIN ===");
  const login = await req("POST", "/user/login/owner", {
    body: { identifier: OWNER_ID, password: OWNER_PW, role: "Owner" },
  });
  console.log("Valid login status:", login.status);
  const result = login.json?.result || login.json;
  const token = result?.token;
  const refreshToken = result?.refresh_token || result?.refreshToken;
  console.log("Result keys:", result ? Object.keys(result) : null);
  console.log("Role:", result?.role, "HasToken:", Boolean(token), "HasRefreshToken:", Boolean(refreshToken));
  console.log("Password leaked in login response?:", JSON.stringify(login.json || {}).toLowerCase().includes(OWNER_PW.toLowerCase()));
  if (token) {
    console.log("JWT claims:", decodeJwtPayload(token));
  }

  console.log("\n=== 4. TOKEN VALIDATION (/user/me) ===");
  const meNoTok = await req("GET", "/user/me");
  console.log("GET /user/me (no token):", meNoTok.status, meNoTok.preview);

  const meBadTok = await req("GET", "/user/me", { token: "not-a-jwt" });
  console.log("GET /user/me (malformed):", meBadTok.status, meBadTok.preview);

  const meTampered = await req("GET", "/user/me", { token: token ? tamperJwt(token) : "a.b.c" });
  console.log("GET /user/me (tampered):", meTampered.status, meTampered.preview);

  const meValid = await req("GET", "/user/me", { token });
  const meUser = meValid.json?.result || meValid.json?.user || meValid.json;
  const meStr = JSON.stringify(meValid.json || {});
  console.log("GET /user/me (valid):", meValid.status, "hasPasswordField:", /"password"\s*:/i.test(meStr), "role:", meUser?.role);

  console.log("\n=== 5. TOKEN REFRESH ===");
  if (refreshToken) {
    const refRes = await req("POST", "/user/auth/refresh", { body: { refresh_token: refreshToken, refreshToken } });
    console.log("POST /user/auth/refresh:", refRes.status, "keys:", Object.keys(refRes.json?.result || refRes.json || {}));
  } else {
    console.log("POST /user/auth/refresh: SKIPPED (no refresh token returned by login)");
  }

  console.log("\n=== 6. ADMIN API MATRIX (NO TOKEN vs OWNER TOKEN) ===");
  const endpoints = [
    ["GET", "/admin/overview?range=today"],
    ["GET", "/admin/insights?range=7d"],
    ["GET", "/admin/users"],
    ["GET", "/admin/users/access-catalog"],
    ["GET", "/user/users/user"],
    ["GET", "/technician/technicianAll"],
    ["GET", "/admin/kyc"],
    ["GET", "/technician/kyc"],
    ["GET", "/admin/technician-skill-requests"],
    ["GET", "/technician/kyc/bank-change-requests"],
    ["GET", "/admin/wallet/withdrawals?page=1&limit=5"],
    ["GET", "/admin/wallet/transactions?page=1&limit=5"],
    ["GET", "/admin/penalties/policy"],
    ["GET", "/admin/complaints?status=all&page=1&limit=5"],
    ["GET", "/admin/complaints/categories"],
    ["GET", "/admin/refunds?page=1&limit=5"],
    ["GET", "/admin/cancellations?page=1&limit=5"],
    ["GET", "/admin/cancellation-policies"],
    ["GET", "/user/getAllRatings"],
    ["GET", "/user/getAllReports"],
    ["GET", "/user/booking/getAllBookings?limit=5"],
    ["GET", "/admin/scheduled-pool?page=1&limit=5"],
    ["GET", "/admin/scheduled-pool/metrics"],
    ["GET", "/admin/scheduled-pool/config"],
    ["GET", "/admin/dispatch/stats"],
    ["GET", "/admin/dispatch/health"],
    ["GET", "/admin/dispatch/pending?status=pending"],
    ["GET", "/admin/dispatch/failed?page=1&limit=5"],
    ["GET", "/admin/settings/schedule-slots"],
    ["GET", "/admin/zone-geofence/zone-health-dashboard"],
    ["GET", "/admin/districts"],
    ["GET", "/admin/zones"],
    ["GET", "/admin/zone-mappings"],
    ["GET", "/admin/service-availability/matrix"],
    ["GET", "/admin/operational-cities"],
    ["GET", "/user/getProduct?includeInactive=true&limit=5"],
    ["GET", "/user/getAllcategory?includeInactive=true"],
    ["GET", "/admin/services"],
    ["GET", "/admin/product-quote-requests"],
    ["GET", "/admin/quotations"],
    ["GET", "/admin/product-bookings"],
    ["GET", "/admin/product-dashboard"],
    ["GET", "/admin/product-reports/sales"],
    ["GET", "/admin/product-audit-logs"],
    ["GET", "/admin/finance/summary"],
    ["GET", "/admin/finance/breakdown?page=1&limit=5"],
    ["GET", "/admin/finance/payments?page=1&limit=5"],
    ["GET", "/admin/commission/services"],
    ["GET", "/admin/settings/gst"],
    ["GET", "/admin/audit-logs?page=1&limit=5"],
    ["GET", "/admin/rewards/policy"],
    ["GET", "/admin/rewards/metrics"],
    ["GET", "/admin/rewards/wallets?page=1&limit=5"],
    ["GET", "/admin/rewards/reconciliation"],
    ["GET", "/admin/settings/support-contacts"],
    ["GET", "/admin/settings/auto-payout"],
    ["GET", "/admin/notifications/unread-counts"],
  ];

  for (const [m, p] of endpoints) {
    const noTok = await req(m, p);
    const withTok = await req(m, p, { token });
    const flag = (noTok.status !== 401 && noTok.status !== 403) ? " [WARN:UNAUTH_OPEN]" : "";
    const errFlag = (withTok.status >= 400) ? ` [ERR:${withTok.status} ${withTok.preview.slice(0, 80)}]` : "";
    console.log(`${m} ${p} | noToken=${noTok.status} | owner=${withTok.status}${flag}${errFlag}`);
  }

  console.log("\n=== 7. LOGOUT & TOKEN REVOCATION CHECK ===");
  const logoutRes = await req("POST", "/user/auth/logout", { token, body: { refresh_token: refreshToken, refreshToken } });
  console.log("POST /user/auth/logout:", logoutRes.status, logoutRes.preview);
  const meAfterLogout = await req("GET", "/user/me", { token });
  console.log("GET /user/me with old access token after logout:", meAfterLogout.status, meAfterLogout.preview);
}

main().catch((e) => {
  console.error("Fatal:", e);
  process.exit(1);
});
