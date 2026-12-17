// Phase 3 Functional Browser Test Suite (Playwright)
// Usage: QA_OWNER_ID=9898989898 QA_OWNER_PW=... node qa/phase3_functional.mjs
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

const ROUTES = [
  { name: "Today", path: "/owner/dashboard" },
  { name: "Insights", path: "/owner/insights" },
  { name: "Customers", path: "/owner/user-management" },
  { name: "Complaints", path: "/owner/complaints" },
  { name: "Cancellations & Refunds", path: "/owner/cancellation-management" },
  { name: "Ratings & Reviews", path: "/owner/reports-ratings" },
  { name: "Care Inbox", path: "/owner/technician-care" },
  { name: "Technicians", path: "/owner/admin-management" },
  { name: "Skill Requests", path: "/owner/skill-requests" },
  { name: "Bank Change Requests", path: "/owner/bank-change-requests" },
  { name: "Pay to Technician", path: "/owner/technician-payouts" },
  { name: "Scheduling & Dispatch", path: "/owner/scheduling-ops" },
  { name: "Dispatch Ops Alias", path: "/owner/dispatch-ops" },
  { name: "City Zones", path: "/owner/city-zones" },
  { name: "Create District", path: "/owner/city-zones/create-district" },
  { name: "Create Zone", path: "/owner/city-zones/create-zone" },
  { name: "Product Management", path: "/owner/product-management" },
  { name: "Product Insights", path: "/owner/product-insights" },
  { name: "Service Management", path: "/owner/service-management" },
  { name: "Finance Tracking", path: "/owner/finance-tracking" },
  { name: "Commission Management", path: "/owner/commission-management" },
  { name: "Rewards", path: "/owner/rewards" },
  { name: "Admin Payments", path: "/owner/admin-payments" },
  { name: "Admin Permissions", path: "/owner/permissions" },
  { name: "Credentials", path: "/owner/credentials" },
  { name: "Support Contacts", path: "/owner/support-contacts" },
  { name: "Profile", path: "/owner/profile" },
  { name: "Unknown Route -> AccessDenied", path: "/owner/nonexistent-qa-route" },
];

async function main() {
  const browser = await chromium.launch({ channel: "chrome", headless: true });
  const context = await browser.newContext({ viewport: { width: 1440, height: 900 }, acceptDownloads: true });
  const page = await context.newPage();

  const routeResults = [];
  let activeRouteLogs = { apiErrors: [], consoleErrors: [], pageErrors: [] };

  page.on("console", (msg) => {
    if (msg.type() === "error") {
      activeRouteLogs.consoleErrors.push(msg.text().slice(0, 200));
    }
  });
  page.on("pageerror", (err) => {
    activeRouteLogs.pageErrors.push(err.message);
  });
  page.on("response", (res) => {
    if (res.url().includes("/api/") && res.status() >= 400) {
      activeRouteLogs.apiErrors.push({
        url: res.url().replace(/https?:\/\/[^/]+/, ""),
        status: res.status(),
      });
    }
  });

  // Login
  await page.goto(`${APP_URL}/#/auth/signin`, { waitUntil: "networkidle" });
  await page.locator('input[type="tel"]').fill(OWNER_ID);
  await page.locator('input[placeholder*="password" i]').fill(OWNER_PW);
  await page.getByRole("button", { name: /Sign In to Dashboard/i }).click();
  await page.waitForURL((u) => u.hash.includes("/owner/"), { timeout: 20000 });
  await page.waitForTimeout(2000);

  const authToken = await page.evaluate(() => localStorage.getItem("token"));

  console.log("=== A. ROUTE SWEEP (ALL 28 ROUTES) ===");
  for (const r of ROUTES) {
    activeRouteLogs = { apiErrors: [], consoleErrors: [], pageErrors: [] };
    await page.goto(`${APP_URL}/#${r.path}`, { waitUntil: "domcontentloaded" });
    await page.waitForTimeout(2200);
    const bodyText = await page.locator("body").innerText().catch(() => "");
    const heading = await page.locator("h1, h2").first().innerText().catch(() => "");
    const hasCrash = /something went wrong|unexpected error|application error|this view encountered an error/i.test(bodyText);
    const hasOverlay = await page.locator("#webpack-dev-server-client-overlay").count();
    let overlayText = "";
    if (hasOverlay) {
      overlayText = await page.frameLocator("#webpack-dev-server-client-overlay").locator("body").innerText().catch(() => "overlay present");
      await page.evaluate(() => document.getElementById("webpack-dev-server-client-overlay")?.remove());
    }
    const alerts = await page.locator('[role="alert"], .chakra-alert').allInnerTexts().catch(() => []);
    const uniqueApiErrs = Array.from(
      new Map(activeRouteLogs.apiErrors.map((e) => [`${e.status}:${e.url}`, e])).values()
    );
    const resObj = {
      name: r.name,
      path: r.path,
      finalUrl: page.url().replace(APP_URL, ""),
      heading: heading.replace(/\s+/g, " ").trim().slice(0, 80),
      hasCrash,
      hasOverlay: Boolean(hasOverlay),
      overlayPreview: overlayText.replace(/\s+/g, " ").trim().slice(0, 220),
      alerts: alerts.map((a) => a.replace(/\s+/g, " ").trim()).filter(Boolean).slice(0, 3),
      apiErrors: uniqueApiErrs,
      pageErrors: activeRouteLogs.pageErrors,
      consoleErrorCount: activeRouteLogs.consoleErrors.length,
    };
    routeResults.push(resObj);
    console.log(
      `[${r.name}] url=${resObj.finalUrl} | heading="${resObj.heading}" | crash=${hasCrash} | overlay=${resObj.hasOverlay} | pageErrs=${JSON.stringify(resObj.pageErrors)} | apiErrs=${JSON.stringify(uniqueApiErrs)} | overlayPreview=${JSON.stringify(resObj.overlayPreview)}`
    );
  }

  console.log("\n=== B. TARGETED FUNCTIONAL & ODT BUG CHECKS ===");
  const functional = {};

  // 1. Today -> query param navigation to Scheduling Ops
  await page.goto(`${APP_URL}/#/owner/dashboard`, { waitUntil: "networkidle" });
  await page.waitForTimeout(1500);
  const tf7d = page.getByRole("button", { name: "7D" });
  if (await tf7d.count()) {
    await tf7d.first().click();
    await page.waitForTimeout(1000);
  }
  await page.goto(`${APP_URL}/#/owner/scheduling-ops?assignment=unassigned`, { waitUntil: "networkidle" });
  await page.waitForTimeout(1800);
  const activeTabOnUnassigned = await page.locator('[role="tab"][aria-selected="true"]').allInnerTexts();
  functional.schedulingUnassignedParamActiveTab = activeTabOnUnassigned;
  console.log("1. /owner/scheduling-ops?assignment=unassigned active tab:", activeTabOnUnassigned);

  // 2. Scheduling & Dispatch tabs, filters, expired duplicate check
  const bookingsTab = page.getByRole("tab", { name: /Bookings/i }).first();
  await bookingsTab.click();
  await page.waitForTimeout(1200);
  const hasInstantBtn = await page.getByRole("button", { name: /^Instant$/i }).count();
  const hasScheduledBtn = await page.getByRole("button", { name: /^Scheduled$/i }).count();
  const moreFiltersBtn = page.getByRole("button", { name: /More Filters/i }).first();
  let moreFiltersText = "";
  if (await moreFiltersBtn.count()) {
    await moreFiltersBtn.click();
    await page.waitForTimeout(400);
    moreFiltersText = await page.locator(".chakra-popover__body").last().innerText().catch(() => "");
    await moreFiltersBtn.click();
  }
  // Switch to History -> EXPIRED
  const historyBtn = page.getByRole("button", { name: /History/i }).first();
  if (await historyBtn.count()) {
    await historyBtn.click();
    await page.waitForTimeout(1000);
  }
  const statusSelect = page.locator("select").filter({ hasText: /No technician found|EXPIRED/i }).first();
  let expiredDrawerDuplicateCount = 0;
  if (await statusSelect.count()) {
    await statusSelect.selectOption("EXPIRED");
    await page.waitForTimeout(1200);
    const firstDetailsBtn = page.getByRole("button", { name: /Details/i }).first();
    if (await firstDetailsBtn.count()) {
      await firstDetailsBtn.click();
      await page.waitForTimeout(1000);
      const drawerText = await page.locator('[role="dialog"]').last().innerText().catch(() => "");
      expiredDrawerDuplicateCount = (drawerText.match(/\bExpired\b/g) || []).length;
      await page.keyboard.press("Escape");
      await page.waitForTimeout(400);
    }
  }
  functional.scheduling = {
    hasInstantBtn: Boolean(hasInstantBtn),
    hasScheduledBtn: Boolean(hasScheduledBtn),
    moreFiltersText: moreFiltersText.replace(/\s+/g, " ").trim(),
    expiredDrawerWordCount: expiredDrawerDuplicateCount,
  };
  console.log("2. Scheduling functional:", functional.scheduling);

  // 3. Customers: search, filter, export CSV, Customer 360 Drawer tabs
  await page.goto(`${APP_URL}/#/owner/user-management`, { waitUntil: "networkidle" });
  await page.waitForTimeout(1800);
  const exportBtn = page.getByRole("button", { name: /Export CSV/i }).first();
  let customerCsvExported = false;
  if (await exportBtn.count()) {
    try {
      const [dl] = await Promise.all([
        page.waitForEvent("download", { timeout: 6000 }),
        exportBtn.click(),
      ]);
      customerCsvExported = Boolean(dl.suggestedFilename());
      console.log("3a. Customers CSV exported filename:", dl.suggestedFilename());
    } catch (e) {
      console.log("3a. Customers CSV export error:", e.message);
    }
  }
  const firstCustomerRowBtn = page.locator("table tbody tr").first();
  const customer360Errors = [];
  if (await firstCustomerRowBtn.count()) {
    await firstCustomerRowBtn.click();
    await page.waitForTimeout(1200);
    const drawerTabs = ["Overview", "Bookings", "Complaints & refunds", "Cancellations", "Rewards", "Ratings"];
    for (const tName of drawerTabs) {
      const tab = page.locator('[role="dialog"] [role="tab"]', { hasText: tName }).first();
      if (await tab.count()) {
        activeRouteLogs = { apiErrors: [], consoleErrors: [], pageErrors: [] };
        await tab.click();
        await page.waitForTimeout(1000);
        if (activeRouteLogs.apiErrors.length) {
          customer360Errors.push({ tab: tName, apiErrors: activeRouteLogs.apiErrors });
        }
      }
    }
    await page.keyboard.press("Escape");
  }
  functional.customers = { customerCsvExported, customer360Errors };
  console.log("3b. Customers 360 errors:", functional.customers);

  // 4. Technicians: filters, drawer, 5 gates, 360 tabs
  await page.goto(`${APP_URL}/#/owner/admin-management`, { waitUntil: "networkidle" });
  await page.waitForTimeout(2000);
  const firstTechView = page.locator("table tbody tr").first().getByRole("button", { name: /View/i }).first();
  const tech360Errors = [];
  let techDrawerGates = "";
  if (await firstTechView.count()) {
    await firstTechView.click();
    await page.waitForTimeout(1200);
    techDrawerGates = await page.locator('[role="dialog"]').last().innerText().catch(() => "");
    const techTabs = ["Jobs", "Reviews", "Complaints", "Penalties", "Wallet & payouts", "Requests"];
    for (const tName of techTabs) {
      const tab = page.locator('[role="dialog"] [role="tab"]', { hasText: tName }).first();
      if (await tab.count()) {
        activeRouteLogs = { apiErrors: [], consoleErrors: [], pageErrors: [] };
        await tab.click();
        await page.waitForTimeout(1000);
        if (activeRouteLogs.apiErrors.length) {
          tech360Errors.push({ tab: tName, apiErrors: activeRouteLogs.apiErrors });
        }
      }
    }
    await page.keyboard.press("Escape");
  }
  functional.technicians = {
    hasCoverageSection: /Coverage|District/i.test(techDrawerGates),
    tech360Errors,
  };
  console.log("4. Technicians 360:", functional.technicians);

  // 5. Care Inbox 5 tabs
  await page.goto(`${APP_URL}/#/owner/technician-care`, { waitUntil: "networkidle" });
  await page.waitForTimeout(1500);
  const careTabErrors = [];
  const careTabs = await page.locator('[role="tab"]').allInnerTexts();
  for (let i = 0; i < careTabs.length; i++) {
    activeRouteLogs = { apiErrors: [], consoleErrors: [], pageErrors: [] };
    await page.locator('[role="tab"]').nth(i).click();
    await page.waitForTimeout(1000);
    const tabAlerts = await page.locator('[role="alert"], .chakra-alert').allInnerTexts().catch(() => []);
    careTabErrors.push({
      tab: careTabs[i].replace(/\s+/g, " ").trim(),
      apiErrors: activeRouteLogs.apiErrors,
      alerts: tabAlerts.map((a) => a.replace(/\s+/g, " ").trim()).slice(0, 2),
    });
  }
  functional.careInbox = careTabErrors;
  console.log("5. Care Inbox tabs:", JSON.stringify(careTabErrors));

  // 6. Cancellations & Refunds: check Instant vs Scheduled vs Technician rules
  await page.goto(`${APP_URL}/#/owner/cancellation-management`, { waitUntil: "networkidle" });
  await page.waitForTimeout(1500);
  const cancelBody = await page.locator("body").innerText();
  functional.cancellations = {
    hasInstantTab: /Instant jobs/i.test(cancelBody),
    hasScheduledTab: /Scheduled jobs/i.test(cancelBody),
    hasTechnicianRulesSection: /Technician cancellation/i.test(cancelBody),
  };
  console.log("6. Cancellations policy check:", functional.cancellations);

  // 7. Safe CRUD + DB Read Verification (Product Category prefixed QA_)
  const qaCatName = `QA_Test_Cat_${Date.now()}`;
  const qaCatEdited = `${qaCatName}_Edited`;
  await page.goto(`${APP_URL}/#/owner/product-management`, { waitUntil: "networkidle" });
  await page.waitForTimeout(1800);

  let crudResult = { created: false, verifiedCreateApi: false, updated: false, verifiedUpdateApi: false, deleted: false, verifiedDeleteApi: false };
  const addCatBtn = page.getByRole("button", { name: /Add Category/i }).first();
  if (await addCatBtn.count()) {
    await addCatBtn.click();
    await page.waitForTimeout(600);
    const nameInput = page.locator('input[placeholder*="Category Name" i], input[name="name"]').first();
    if (await nameInput.count()) {
      await nameInput.fill(qaCatName);
      const submitBtn = page.getByRole("button", { name: /Create Category|Save Category|Save/i }).last();
      await submitBtn.click();
      await page.waitForTimeout(2000);

      // Verify via API follow-up read
      const catsRes1 = await fetch(`${API_BASE}/user/getAllcategory?categoryType=product&includeInactive=true`, {
        headers: { Authorization: `Bearer ${authToken}` },
      }).then((r) => r.json()).catch(() => null);
      const list1 = catsRes1?.result || catsRes1?.categories || catsRes1?.data || [];
      const found1 = Array.isArray(list1) ? list1.find((c) => c.name === qaCatName) : null;
      crudResult.created = Boolean(found1);
      crudResult.verifiedCreateApi = Boolean(found1?._id);

      if (found1) {
        // Search & Edit
        const searchInput = page.locator('input[placeholder*="Search" i]').first();
        if (await searchInput.count()) {
          await searchInput.fill(qaCatName);
          await page.waitForTimeout(500);
        }
        const row = page.locator("tr", { hasText: qaCatName }).first();
        const editBtn = row.locator('button[aria-label*="Edit" i], button:has-text("Edit")').first();
        if (await editBtn.count()) {
          await editBtn.click();
          await page.waitForTimeout(600);
          const editNameInput = page.locator('input[placeholder*="Category Name" i], input[name="name"]').first();
          await editNameInput.fill(qaCatEdited);
          await page.getByRole("button", { name: /Update Category|Save Changes|Save/i }).last().click();
          await page.waitForTimeout(2000);

          const catsRes2 = await fetch(`${API_BASE}/user/getAllcategory?categoryType=product&includeInactive=true`, {
            headers: { Authorization: `Bearer ${authToken}` },
          }).then((r) => r.json()).catch(() => null);
          const list2 = catsRes2?.result || catsRes2?.categories || catsRes2?.data || [];
          const found2 = Array.isArray(list2) ? list2.find((c) => c.name === qaCatEdited) : null;
          crudResult.updated = Boolean(found2);
          crudResult.verifiedUpdateApi = Boolean(found2?._id);

          // Delete cleanup
          if (found2) {
            if (await searchInput.count()) {
              await searchInput.fill(qaCatEdited);
              await page.waitForTimeout(500);
            }
            const row2 = page.locator("tr", { hasText: qaCatEdited }).first();
            const delBtn = row2.locator('button[aria-label*="Delete" i], button:has-text("Delete")').first();
            if (await delBtn.count()) {
              await delBtn.click();
              await page.waitForTimeout(600);
              const confirmDel = page.locator('[role="dialog"], [role="alertdialog"]').last().getByRole("button", { name: /Delete|Confirm/i }).last();
              if (await confirmDel.count()) {
                await confirmDel.click();
                await page.waitForTimeout(2000);
              }
              const catsRes3 = await fetch(`${API_BASE}/user/getAllcategory?categoryType=product&includeInactive=true`, {
                headers: { Authorization: `Bearer ${authToken}` },
              }).then((r) => r.json()).catch(() => null);
              const list3 = catsRes3?.result || catsRes3?.categories || catsRes3?.data || [];
              const found3 = Array.isArray(list3) ? list3.find((c) => c._id === found2._id) : null;
              crudResult.deleted = !found3;
              crudResult.verifiedDeleteApi = !found3;
            }
          }
        }
      }
    }
  }
  functional.crudProductCategory = crudResult;
  console.log("7. Safe CRUD + DB Read check:", crudResult);

  fs.writeFileSync("qa/phase3_results.json", JSON.stringify({ routeResults, functional }, null, 2));
  await browser.close();
}

main().catch((e) => {
  console.error("Fatal:", e);
  process.exit(1);
});
