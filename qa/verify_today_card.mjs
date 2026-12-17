// Verify Today page: RevenueTrendCard Today/7D/30D filter, no warning banner, no navbar notification bell
// Usage: QA_OWNER_ID=9898989898 QA_OWNER_PW=... node qa/verify_today_card.mjs
import { chromium } from "playwright";

const APP_URL = process.env.QA_APP_URL || "http://localhost:3000";
const OWNER_ID = process.env.QA_OWNER_ID;
const OWNER_PW = process.env.QA_OWNER_PW;

async function main() {
  const browser = await chromium.launch({ channel: "chrome", headless: true });
  const context = await browser.newContext({ viewport: { width: 1440, height: 900 } });
  const page = await context.newPage();

  const pageErrors = [];
  page.on("pageerror", (e) => pageErrors.push(e.message));

  await page.goto(`${APP_URL}/#/auth/signin`, { waitUntil: "networkidle" });
  await page.locator('input[type="tel"]').fill(OWNER_ID);
  await page.locator('input[placeholder*="password" i]').fill(OWNER_PW);
  await page.getByRole("button", { name: /Sign In to Dashboard/i }).click();
  await page.waitForURL((u) => u.hash.includes("/owner/dashboard"), { timeout: 25000 });
  await page.waitForTimeout(3000);

  const bellCount = await page.locator('button[aria-label*="Notifications" i]').count();
  const warningAlerts = await page.locator('[role="alert"], .chakra-alert').allInnerTexts();
  const todayBtns = await page.getByRole("button", { name: /^Today$/i }).count();
  const btn7d = page.getByRole("button", { name: /^7D$/i }).last();
  const btn30d = page.getByRole("button", { name: /^30D$/i }).last();

  const subInitial = await page.getByText(/Intraday performance for today|Daily performance/i).first().innerText().catch(() => "");
  await btn7d.click();
  await page.waitForTimeout(500);
  const sub7d = await page.getByText(/Daily performance across the last 7 days/i).first().innerText().catch(() => "");
  await page.screenshot({ path: "qa/screenshots/today_updated.png", fullPage: false });

  await btn30d.click();
  await page.waitForTimeout(500);
  const sub30d = await page.getByText(/Daily performance across the last 30 days/i).first().innerText().catch(() => "");

  console.log({
    bellCount,
    warningAlerts,
    todayButtonCount: todayBtns,
    subInitial,
    sub7d,
    sub30d,
    pageErrors,
  });

  await browser.close();
}

main().catch((e) => {
  console.error("Fatal:", e);
  process.exit(1);
});
