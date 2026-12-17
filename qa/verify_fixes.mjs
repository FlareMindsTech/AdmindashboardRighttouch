// Regression Verification Suite for All Frontend Fixes
// Usage: QA_OWNER_ID=9898989898 QA_OWNER_PW=... node qa/verify_fixes.mjs
import { chromium } from "playwright";

const APP_URL = process.env.QA_APP_URL || "http://localhost:3000";
const OWNER_ID = process.env.QA_OWNER_ID;
const OWNER_PW = process.env.QA_OWNER_PW;

async function waitForServer(url, timeoutMs = 45000) {
  const start = Date.now();
  while (Date.now() - start < timeoutMs) {
    try {
      const r = await fetch(url);
      if (r.ok) return true;
    } catch {}
    await new Promise((r) => setTimeout(r, 1000));
  }
  throw new Error(`Dev server at ${url} did not become ready in ${timeoutMs}ms`);
}

async function main() {
  await waitForServer(APP_URL);
  const browser = await chromium.launch({ channel: "chrome", headless: true });
  const context = await browser.newContext({ viewport: { width: 1440, height: 900 } });
  const page = await context.newPage();

  const consoleWarnings = [];
  const consoleErrors = [];
  const pageErrors = [];
  page.on("console", (msg) => {
    const t = msg.text();
    if (msg.type() === "warning") consoleWarnings.push(t);
    if (msg.type() === "error") consoleErrors.push(t);
  });
  page.on("pageerror", (err) => pageErrors.push(err.message));

  // 1. Verify rt_return_to fix (unauth -> /owner/complaints -> login -> lands on /owner/complaints)
  await page.goto(`${APP_URL}/#/auth/signin`, { waitUntil: "domcontentloaded" });
  await page.evaluate(() => { localStorage.clear(); sessionStorage.clear(); });
  await page.goto(`${APP_URL}/#/owner/complaints`, { waitUntil: "networkidle" });
  await page.waitForTimeout(600);
  await page.locator('input[type="tel"]').fill(OWNER_ID);
  await page.locator('input[placeholder*="password" i]').fill(OWNER_PW);
  await page.getByRole("button", { name: /Sign In to Dashboard/i }).click();
  await page.waitForURL((u) => u.hash.includes("/owner/"), { timeout: 25000 });
  await page.waitForTimeout(1500);
  console.log("1. Return-to after login:", page.url().replace(APP_URL, ""));

  // 2. Verify Finance Tracking no longer crashes
  pageErrors.length = 0;
  await page.goto(`${APP_URL}/#/owner/finance-tracking`, { waitUntil: "networkidle" });
  await page.waitForTimeout(2000);
  const ftHeading = await page.locator("h1, h2").first().innerText().catch(() => "");
  const ftOverlay = await page.locator("#webpack-dev-server-client-overlay").count();
  const ftRows = await page.locator("table tbody tr").count();
  console.log("2. Finance Tracking:", { heading: ftHeading.trim(), overlayCount: ftOverlay, tableRows: ftRows, pageErrors: pageErrors.length });

  // 3. Verify Scheduling Ops ?assignment=unassigned opens Tab 1 (Bookings) + Date Range in More Filters
  await page.goto(`${APP_URL}/#/owner/scheduling-ops?assignment=unassigned`, { waitUntil: "networkidle" });
  await page.waitForTimeout(1800);
  const activeTabs = await page.locator('[role="tab"][aria-selected="true"]').allInnerTexts();
  const moreFiltersBtn = page.getByRole("button", { name: /More Filters/i }).first();
  let dateInputsInMoreFilters = 0;
  if (await moreFiltersBtn.count()) {
    await moreFiltersBtn.click();
    await page.waitForTimeout(400);
    dateInputsInMoreFilters = await page.locator('.chakra-popover__body input[type="date"]').count();
    await moreFiltersBtn.click();
  }
  console.log("3. Scheduling Ops ?assignment=unassigned:", { activeTabs, dateInputsInMoreFilters });

  // 4. Verify Today legend + no useSelector memoization warnings + no unpkg tracking warning + hidden sidebar scrollbar
  await page.goto(`${APP_URL}/#/owner/dashboard`, { waitUntil: "networkidle" });
  await page.waitForTimeout(1500);
  const useSelectorWarnings = consoleWarnings.filter((w) => /selectAssignedDistrict|returned a different result/i.test(w));
  const trackingWarnings = consoleErrors.concat(consoleWarnings).filter((w) => /unpkg\.com\/leaflet/i.test(w));
  await page.screenshot({ path: "qa/screenshots/today_1440_after_fix.png", fullPage: false });
  console.log("4. Dashboard warnings check:", {
    useSelectorWarningsCount: useSelectorWarnings.length,
    trackingWarningsCount: trackingWarnings.length,
  });

  // 5. Verify Pay to Technician 360px and 768px horizontal overflow === 0
  const payoutOverflows = [];
  for (const width of [360, 768, 1440]) {
    await page.setViewportSize({ width, height: 800 });
    await page.goto(`${APP_URL}/#/owner/technician-payouts`, { waitUntil: "networkidle" });
    await page.waitForTimeout(1200);
    const m = await page.evaluate(() => {
      const doc = document.documentElement;
      const mainPanel = document.getElementById("main-panel");
      return {
        docOverflowX: Math.max(0, doc.scrollWidth - window.innerWidth),
        mainPanelOverflowX: mainPanel ? Math.max(0, mainPanel.scrollWidth - mainPanel.clientWidth) : null,
      };
    });
    payoutOverflows.push({ width, ...m });
  }
  console.log("5. Pay to Technician responsive overflow:", payoutOverflows);

  await browser.close();
}

main().catch((e) => {
  console.error("Fatal:", e);
  process.exit(1);
});
