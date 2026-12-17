// Phase 5 UI Responsiveness, Console/Network & Keyboard Navigation (Playwright)
// Usage: QA_OWNER_ID=9898989898 QA_OWNER_PW=... node qa/phase5_ui.mjs
import { chromium } from "playwright";
import fs from "node:fs";

const APP_URL = process.env.QA_APP_URL || "http://localhost:3000";
const OWNER_ID = process.env.QA_OWNER_ID;
const OWNER_PW = process.env.QA_OWNER_PW;

if (!OWNER_ID || !OWNER_PW) {
  console.error("Missing QA_OWNER_ID or QA_OWNER_PW");
  process.exit(2);
}

fs.mkdirSync("qa/screenshots", { recursive: true });

const KEY_PAGES = [
  { key: "today", path: "/owner/dashboard" },
  { key: "customers", path: "/owner/user-management" },
  { key: "complaints", path: "/owner/complaints" },
  { key: "technicians", path: "/owner/admin-management" },
  { key: "skill-requests", path: "/owner/skill-requests" },
  { key: "bank-changes", path: "/owner/bank-change-requests" },
  { key: "scheduling", path: "/owner/scheduling-ops" },
  { key: "city-zones", path: "/owner/city-zones" },
  { key: "payouts", path: "/owner/technician-payouts" },
];

const WIDTHS = [360, 768, 1440];

async function main() {
  const browser = await chromium.launch({ channel: "chrome", headless: true });
  const context = await browser.newContext({ viewport: { width: 1440, height: 900 } });
  const page = await context.newPage();

  // Sign in once
  await page.goto(`${APP_URL}/#/auth/signin`, { waitUntil: "networkidle" });
  await page.locator('input[type="tel"]').fill(OWNER_ID);
  await page.locator('input[placeholder*="password" i]').fill(OWNER_PW);
  await page.getByRole("button", { name: /Sign In to Dashboard/i }).click();
  await page.waitForURL((u) => u.hash.includes("/owner/"), { timeout: 20000 });
  await page.waitForTimeout(1500);

  console.log("=== A. RESPONSIVE WIDTH AUDIT (360, 768, 1440) ===");
  const layoutResults = [];

  for (const width of WIDTHS) {
    await page.setViewportSize({ width, height: 800 });
    for (const p of KEY_PAGES) {
      await page.goto(`${APP_URL}/#${p.path}`, { waitUntil: "domcontentloaded" });
      await page.waitForTimeout(1500);

      const metrics = await page.evaluate(() => {
        const doc = document.documentElement;
        const body = document.body;
        const mainPanel = document.getElementById("main-panel");
        const sidebarNav = document.querySelector("aside, nav");
        return {
          innerWidth: window.innerWidth,
          docScrollWidth: doc.scrollWidth,
          bodyScrollWidth: body.scrollWidth,
          horizontalOverflowPx: Math.max(0, doc.scrollWidth - window.innerWidth),
          mainPanelOverflowX: mainPanel ? Math.max(0, mainPanel.scrollWidth - mainPanel.clientWidth) : null,
          mainPanelScrollableY: mainPanel ? mainPanel.scrollHeight > mainPanel.clientHeight : null,
          sidebarScrollableY: sidebarNav ? sidebarNav.scrollHeight > sidebarNav.clientHeight : null,
        };
      });

      // Capture representative screenshots at 360 and 1440 for key pages
      if ((width === 360 || width === 1440) && ["today", "customers", "skill-requests", "scheduling"].includes(p.key)) {
        await page.screenshot({ path: `qa/screenshots/${p.key}_${width}.png`, fullPage: false });
      }

      layoutResults.push({ width, page: p.key, path: p.path, ...metrics });
      console.log(
        `[${width}px] ${p.key}: overflowX=${metrics.horizontalOverflowPx}px | mainOverflowX=${metrics.mainPanelOverflowX}px | sidebarScrollY=${metrics.sidebarScrollableY}`
      );
    }
  }

  console.log("\n=== B. KEYBOARD NAVIGATION & ACCESSIBILITY CHECKS ===");
  await page.setViewportSize({ width: 1440, height: 900 });
  await page.goto(`${APP_URL}/#/owner/dashboard`, { waitUntil: "networkidle" });
  await page.waitForTimeout(1000);

  // Test Skip to main content link
  await page.keyboard.press("Tab");
  const firstFocusedText = await page.evaluate(() => document.activeElement?.textContent?.trim() || "");
  await page.keyboard.press("Enter");
  const focusedIdAfterSkip = await page.evaluate(() => document.activeElement?.id || "");

  // Test Ctrl+B sidebar collapse toggle
  const sidebarBefore = await page.evaluate(() => localStorage.getItem("rt_admin_sidebar_collapsed"));
  await page.keyboard.press("Control+b");
  await page.waitForTimeout(300);
  const sidebarAfter = await page.evaluate(() => localStorage.getItem("rt_admin_sidebar_collapsed"));
  // Restore
  if (sidebarAfter !== sidebarBefore) {
    await page.keyboard.press("Control+b");
  }

  // Test Ctrl+K CommandPalette open & Escape close
  await page.keyboard.press("Control+k");
  await page.waitForTimeout(400);
  const cmdPaletteOpen = await page.locator('[role="dialog"]').count();
  await page.keyboard.press("Escape");
  await page.waitForTimeout(300);
  const cmdPaletteAfterEsc = await page.locator('[role="dialog"]').count();

  const keyboardResults = {
    firstFocusedText,
    focusedIdAfterSkip,
    sidebarCollapseToggleWorked: sidebarBefore !== sidebarAfter,
    cmdPaletteOpenCount: cmdPaletteOpen,
    cmdPaletteAfterEscCount: cmdPaletteAfterEsc,
  };
  console.log("Keyboard navigation:", keyboardResults);

  fs.writeFileSync("qa/phase5_results.json", JSON.stringify({ layoutResults, keyboardResults }, null, 2));
  await browser.close();
}

main().catch((e) => {
  console.error("Fatal:", e);
  process.exit(1);
});
