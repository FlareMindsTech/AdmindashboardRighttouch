// Phase 4 Negative & Edge Cases (API + Playwright Browser)
// Usage: QA_OWNER_ID=9898989898 QA_OWNER_PW=... node qa/phase4_negative_edge.mjs
import { chromium } from "playwright";
import fs from "node:fs";

const APP_URL = process.env.QA_APP_URL || "http://localhost:3000";
const API_BASE = (process.env.QA_API_BASE || "https://13.206.118.180").replace(/\/+$/, "") + "/api";
const OWNER_ID = process.env.QA_OWNER_ID;
const OWNER_PW = process.env.QA_OWNER_PW;

if (!OWNER_ID || !OWNER_PW) {
  console.error("Missing QA_OWNER_ID or QA_OWNER_PW");
  process.exit(2);
}

async function apiReq(method, path, { token, body } = {}) {
  const headers = { "Content-Type": "application/json" };
  if (token) headers.Authorization = `Bearer ${token}`;
  const res = await fetch(`${API_BASE}${path}`, {
    method,
    headers,
    body: body !== undefined ? JSON.stringify(body) : undefined,
  });
  const text = await res.text();
  return { status: res.status, preview: text.slice(0, 180).replace(/\s+/g, " ") };
}

async function main() {
  // Login via API for API negative tests
  const loginRes = await fetch(`${API_BASE}/user/login/owner`, {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify({ identifier: OWNER_ID, password: OWNER_PW, role: "Owner" }),
  }).then((r) => r.json());
  const token = loginRes?.result?.token;

  console.log("=== A. API NEGATIVE, INJECTION & WRONG-TYPE CHECKS ===");
  const apiNeg = [];

  // NoSQL injection on login
  apiNeg.push({
    test: "NoSQL $ne login",
    ...(await apiReq("POST", "/user/login/owner", {
      body: { identifier: { $ne: null }, password: { $ne: null }, role: "Owner" },
    })),
  });

  // Wrong-type login (array/number/object)
  apiNeg.push({
    test: "Wrong-type login (object/boolean)",
    ...(await apiReq("POST", "/user/login/owner", {
      body: { identifier: true, password: 12345, role: ["Owner"] },
    })),
  });

  // Extremely long login identifier
  apiNeg.push({
    test: "Long 2000-char identifier login",
    ...(await apiReq("POST", "/user/login/owner", {
      body: { identifier: "9".repeat(2000), password: "x".repeat(2000), role: "Owner" },
    })),
  });

  // NoSQL injection in query params
  apiNeg.push({
    test: "NoSQL query param /admin/complaints?status[$ne]=none",
    ...(await apiReq("GET", "/admin/complaints?status[$ne]=none", { token })),
  });
  apiNeg.push({
    test: "SQLi + XSS query param /user/users/user?search=' OR 1=1--<script>",
    ...(await apiReq("GET", `/user/users/user?search=${encodeURIComponent("' OR 1=1 -- <script>alert(1)</script>")}`, { token })),
  });

  // Invalid ObjectIds & nonexistent ObjectIds on :id routes
  for (const [label, path] of [
    ["Invalid ObjectId /admin/complaints/invalid-id", "/admin/complaints/invalid-id"],
    ["Invalid ObjectId /user/users/user/invalid-id", "/user/users/user/invalid-id"],
    ["Invalid ObjectId /technician/technicianById/invalid-id", "/technician/technicianById/invalid-id"],
    ["Invalid ObjectId /user/booking/getBookingById/invalid-id", "/user/booking/getBookingById/invalid-id"],
    ["Nonexistent ObjectId /admin/complaints/000000000000000000000000", "/admin/complaints/000000000000000000000000"],
    ["Invalid query /admin/overview?range=INVALID", "/admin/overview?range=INVALID"],
  ]) {
    apiNeg.push({ test: label, ...(await apiReq("GET", path, { token })) });
  }

  for (const r of apiNeg) {
    console.log(`[${r.test}] status=${r.status} | ${r.preview}`);
  }

  console.log("\n=== B. BROWSER EDGE CASES (XSS, LONG INPUT, DOUBLE SUBMIT, SLOW/500/EMPTY) ===");
  const browser = await chromium.launch({ channel: "chrome", headless: true });
  const context = await browser.newContext({ viewport: { width: 1440, height: 900 } });
  const page = await context.newPage();

  const pageErrors = [];
  let dialogTriggered = false;
  page.on("pageerror", (e) => pageErrors.push(e.message));
  page.on("dialog", async (d) => {
    dialogTriggered = true;
    await d.dismiss();
  });

  // Double submit check on SignIn (slow /login/owner response)
  await page.goto(`${APP_URL}/#/auth/signin`, { waitUntil: "networkidle" });
  let loginCallCount = 0;
  await page.route("**/api/user/login/owner", async (route) => {
    loginCallCount++;
    await new Promise((r) => setTimeout(r, 800));
    await route.continue();
  });
  await page.locator('input[type="tel"]').fill(OWNER_ID);
  await page.locator('input[placeholder*="password" i]').fill(OWNER_PW);
  const signInBtn = page.getByRole("button", { name: /Sign In to Dashboard/i });
  await signInBtn.click();
  // Try immediate second click while loading
  const disabledWhileLoading = await signInBtn.isDisabled().catch(() => false);
  await signInBtn.click({ force: true }).catch(() => {});
  await page.waitForURL((u) => u.hash.includes("/owner/"), { timeout: 20000 });
  await page.unroute("**/api/user/login/owner");
  console.log("Double submit login check:", { loginCallCount, disabledWhileLoading });

  // Long + XSS + special chars in search input on Customers
  await page.goto(`${APP_URL}/#/owner/user-management`, { waitUntil: "networkidle" });
  await page.waitForTimeout(1500);
  const custSearch = page.locator('input[placeholder*="Search" i]').first();
  if (await custSearch.count()) {
    await custSearch.fill(`<img src=x onerror=alert(1)> ' OR 1=1 -- ${"A".repeat(500)}`);
    await page.waitForTimeout(700);
  }
  const custBodyAfterXss = await page.locator("body").innerText();
  console.log("XSS/long search Customers:", {
    dialogTriggered,
    hasCrash: /something went wrong/i.test(custBodyAfterXss),
  });

  // Simulated Empty List ([]) on Customers & Complaints
  const emptyContext = await browser.newContext({ viewport: { width: 1440, height: 900 } });
  const emptyPage = await emptyContext.newPage();
  const emptyPageErrors = [];
  emptyPage.on("pageerror", (e) => emptyPageErrors.push(e.message));
  await emptyPage.goto(`${APP_URL}/#/auth/signin`, { waitUntil: "networkidle" });
  await emptyPage.evaluate((tok) => {
    localStorage.setItem("token", tok);
    localStorage.setItem("adminToken", tok);
    sessionStorage.setItem("token", tok);
    sessionStorage.setItem("adminToken", tok);
  }, token);
  await emptyPage.route("**/api/user/users/user*", (route) =>
    route.fulfill({ status: 200, contentType: "application/json", body: JSON.stringify({ success: true, result: [], users: [] }) })
  );
  await emptyPage.route("**/api/admin/complaints*", (route) =>
    route.fulfill({ status: 200, contentType: "application/json", body: JSON.stringify({ success: true, result: { complaints: [], total: 0 } }) })
  );
  await emptyPage.goto(`${APP_URL}/#/owner/user-management`, { waitUntil: "networkidle" });
  await emptyPage.waitForTimeout(1500);
  const emptyCustText = await emptyPage.locator("body").innerText();
  await emptyPage.goto(`${APP_URL}/#/owner/complaints`, { waitUntil: "networkidle" });
  await emptyPage.waitForTimeout(1500);
  const emptyCompText = await emptyPage.locator("body").innerText();
  console.log("Simulated empty list state:", {
    customersShowsEmpty: /no .*found|no customer|0 customers|empty/i.test(emptyCustText),
    complaintsShowsEmpty: /no .*complaint|no .*found|0/i.test(emptyCompText),
    emptyPageErrors,
  });
  await emptyContext.close();

  // Simulated API 500 & Slow Network on Complaints / Technicians
  const errContext = await browser.newContext({ viewport: { width: 1440, height: 900 } });
  const errPage = await errContext.newPage();
  const errPageErrors = [];
  errPage.on("pageerror", (e) => errPageErrors.push(e.message));
  await errPage.goto(`${APP_URL}/#/auth/signin`, { waitUntil: "networkidle" });
  await errPage.evaluate((tok) => {
    localStorage.setItem("token", tok);
    localStorage.setItem("adminToken", tok);
    sessionStorage.setItem("token", tok);
    sessionStorage.setItem("adminToken", tok);
  }, token);
  await errPage.route("**/api/admin/complaints*", async (route) => {
    await new Promise((r) => setTimeout(r, 1200));
    await route.fulfill({ status: 500, contentType: "application/json", body: JSON.stringify({ success: false, message: "QA Simulated 500 Error" }) });
  });
  await errPage.goto(`${APP_URL}/#/owner/complaints`, { waitUntil: "domcontentloaded" });
  await errPage.waitForTimeout(400);
  const loadingStateVisible =
    (await errPage.locator('.chakra-skeleton, [aria-busy="true"], .chakra-spinner').count()) +
    (await errPage.getByText(/loading/i).count());
  await errPage.waitForTimeout(2000);
  const errAlerts = await errPage.locator('[role="alert"], .chakra-alert, [id^="toast-"]').allInnerTexts();
  const errBody = await errPage.locator("body").innerText();
  console.log("Simulated Slow + 500 on Complaints:", {
    loadingIndicatorCount: loadingStateVisible,
    hasErrorFeedback: errAlerts.length > 0 || /error|failed|could not/i.test(errBody),
    hasCrash: /something went wrong/i.test(errBody),
    errPageErrors,
  });
  await errContext.close();

  fs.writeFileSync("qa/phase4_results.json", JSON.stringify({ apiNeg, doubleSubmit: { loginCallCount, disabledWhileLoading }, pageErrors }, null, 2));
  await browser.close();
}

main().catch((e) => {
  console.error("Fatal:", e);
  process.exit(1);
});
