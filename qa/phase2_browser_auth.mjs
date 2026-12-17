// Phase 2 Browser Auth & Access Control Test (Playwright)
// Usage: QA_OWNER_ID=9898989898 QA_OWNER_PW=... node qa/phase2_browser_auth.mjs
import { chromium } from "playwright";

const APP_URL = process.env.QA_APP_URL || "http://localhost:3000";
const OWNER_ID = process.env.QA_OWNER_ID;
const OWNER_PW = process.env.QA_OWNER_PW;

if (!OWNER_ID || !OWNER_PW) {
  console.error("Missing QA_OWNER_ID or QA_OWNER_PW");
  process.exit(2);
}

async function main() {
  const browser = await chromium.launch({ channel: "chrome", headless: true });
  const context = await browser.newContext({ viewport: { width: 1440, height: 900 } });
  const page = await context.newPage();

  const consoleErrors = [];
  const apiFailures = [];
  page.on("console", (msg) => {
    if (msg.type() === "error") consoleErrors.push(msg.text());
  });
  page.on("response", (res) => {
    if (res.url().includes("/api/") && res.status() >= 400) {
      apiFailures.push({ url: res.url().replace(/https?:\/\/[^/]+/, ""), status: res.status() });
    }
  });

  // 1. Direct URL access while logged out
  await page.goto(`${APP_URL}/#/auth/signin`, { waitUntil: "domcontentloaded" });
  await page.evaluate(() => { localStorage.clear(); sessionStorage.clear(); });
  await page.goto(`${APP_URL}/#/owner/complaints`, { waitUntil: "networkidle" });
  await page.waitForTimeout(800);
  const urlAfterUnauth = page.url();
  const returnToAfterRedirect = await page.evaluate(() => sessionStorage.getItem("rt_return_to"));
  console.log("1. Direct URL access when logged out:", { urlAfterUnauth, returnToAfterRedirect });

  // 2. Empty submit (HTML5 required validation vs JS toast)
  await page.getByRole("button", { name: /Sign In to Dashboard/i }).click();
  await page.waitForTimeout(500);
  const emptyValidation = await page.locator('input[type="tel"]').evaluate((el) => el.validationMessage);
  const emptyAlertText = await page.locator('[id^="toast-"], [role="alert"], .chakra-alert').allInnerTexts();
  console.log("2. Empty submit:", { emptyValidation, emptyAlertText: emptyAlertText.map((t) => t.replace(/\s+/g, " ").trim()) });

  // 3. Invalid password
  await page.locator('input[type="tel"]').fill(OWNER_ID);
  await page.locator('input[placeholder*="password" i]').fill("wrongpass123");
  await page.getByRole("button", { name: /Sign In to Dashboard/i }).click();
  await page.waitForTimeout(2000);
  const badPwAlert = await page.locator('[id^="toast-"], [role="alert"], .chakra-alert').allInnerTexts();
  console.log("3. Invalid password alerts:", badPwAlert.map((t) => t.replace(/\s+/g, " ").trim()), "URL:", page.url());

  // 4. Valid login + return-to check
  await page.locator('input[placeholder*="password" i]').fill(OWNER_PW);
  await page.getByRole("button", { name: /Sign In to Dashboard/i }).click();
  await page.waitForURL((u) => u.hash.includes("/owner/"), { timeout: 20000 });
  await page.waitForTimeout(1500);
  const postLoginUrl = page.url();
  const storagePresence = await page.evaluate(() => ({
    lsToken: Boolean(localStorage.getItem("token")),
    lsAdminToken: Boolean(localStorage.getItem("adminToken")),
    lsRefresh: Boolean(localStorage.getItem("refreshToken")),
    lsUser: Boolean(localStorage.getItem("user")),
    ssToken: Boolean(sessionStorage.getItem("token")),
    ssRefresh: Boolean(sessionStorage.getItem("refreshToken")),
    returnToLeft: sessionStorage.getItem("rt_return_to"),
  }));
  console.log("4. Valid login:", { postLoginUrl, storagePresence });

  // 5. Tampered token test
  await page.evaluate(() => {
    const t = localStorage.getItem("token") || "";
    const bad = t.slice(0, -4) + "ZZZZ";
    localStorage.setItem("token", bad);
    localStorage.setItem("adminToken", bad);
    sessionStorage.setItem("token", bad);
    sessionStorage.setItem("adminToken", bad);
    localStorage.removeItem("refreshToken");
    localStorage.removeItem("adminRefreshToken");
    sessionStorage.removeItem("refreshToken");
    sessionStorage.removeItem("adminRefreshToken");
  });
  await page.reload({ waitUntil: "networkidle" });
  await page.waitForTimeout(2500);
  const urlAfterTamper = page.url();
  const storageAfterTamper = await page.evaluate(() => ({
    lsToken: Boolean(localStorage.getItem("token")),
    ssToken: Boolean(sessionStorage.getItem("token")),
  }));
  console.log("5. Tampered token reload:", { urlAfterTamper, storageAfterTamper });

  // 6. Re-login and Logout test
  await page.goto(`${APP_URL}/#/auth/signin`, { waitUntil: "networkidle" });
  await page.locator('input[type="tel"]').fill(OWNER_ID);
  await page.locator('input[type="password"]').first().fill(OWNER_PW);
  await page.getByRole("button", { name: /Sign In to Dashboard/i }).click();
  await page.waitForURL((u) => u.hash.includes("/owner/"), { timeout: 15000 });
  await page.waitForTimeout(1000);

  await page.goto(`${APP_URL}/#/owner/logout`, { waitUntil: "networkidle" });
  await page.waitForTimeout(1500);
  const urlAfterLogout = page.url();
  const storageAfterLogout = await page.evaluate(() => ({
    lsToken: Boolean(localStorage.getItem("token")),
    lsAdminToken: Boolean(localStorage.getItem("adminToken")),
    lsRefresh: Boolean(localStorage.getItem("refreshToken")),
    lsUser: Boolean(localStorage.getItem("user")),
    ssToken: Boolean(sessionStorage.getItem("token")),
    ssRefresh: Boolean(sessionStorage.getItem("refreshToken")),
  }));
  await page.goto(`${APP_URL}/#/owner/dashboard`, { waitUntil: "networkidle" });
  await page.waitForTimeout(1000);
  const urlAfterPostLogoutNav = page.url();
  console.log("6. Logout test:", { urlAfterLogout, storageAfterLogout, urlAfterPostLogoutNav });

  console.log("API >=400 responses observed:", apiFailures);
  console.log("Console errors observed:", consoleErrors.slice(0, 10));

  await browser.close();
}

main().catch((e) => {
  console.error("Fatal:", e);
  process.exit(1);
});
