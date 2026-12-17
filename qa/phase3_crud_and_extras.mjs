// Phase 3b: Safe QA_ CRUD + Follow-Up API Verification, CSV Export, Filters/Sort/Pagination, CityZones & Tech Gates
// Usage: QA_OWNER_ID=9898989898 QA_OWNER_PW=... node qa/phase3_crud_and_extras.mjs
import { chromium } from "playwright";

const APP_URL = process.env.QA_APP_URL || "http://localhost:3000";
const API_BASE = (process.env.QA_API_BASE || "https://13.206.118.180").replace(/\/+$/, "") + "/api";
const OWNER_ID = process.env.QA_OWNER_ID;
const OWNER_PW = process.env.QA_OWNER_PW;

if (!OWNER_ID || !OWNER_PW) {
  console.error("Missing QA_OWNER_ID or QA_OWNER_PW");
  process.exit(2);
}

async function main() {
  const browser = await chromium.launch({ channel: "chrome", headless: true });
  const context = await browser.newContext({ viewport: { width: 1440, height: 900 }, acceptDownloads: true });
  const page = await context.newPage();

  // Sign in
  await page.goto(`${APP_URL}/#/auth/signin`, { waitUntil: "networkidle" });
  await page.locator('input[type="tel"]').fill(OWNER_ID);
  await page.locator('input[placeholder*="password" i]').fill(OWNER_PW);
  await page.getByRole("button", { name: /Sign In to Dashboard/i }).click();
  await page.waitForURL((u) => u.hash.includes("/owner/"), { timeout: 20000 });
  await page.waitForTimeout(1500);
  const authToken = await page.evaluate(() => localStorage.getItem("token"));

  // 1. Customers: Search, Filter, Sort, Pagination, CSV Export
  await page.goto(`${APP_URL}/#/owner/user-management`, { waitUntil: "networkidle" });
  await page.waitForTimeout(2000);
  const initialRowCount = await page.locator("table tbody tr").count();
  const searchBox = page.locator('input[placeholder*="Search" i]').first();
  await searchBox.fill("QA_NONEXISTENT_XYZ_999");
  await page.waitForTimeout(400);
  const afterBadSearchRows = await page.locator("table tbody tr").count();
  const resetBtn = page.getByRole("button", { name: /Reset Filters/i }).first();
  if (await resetBtn.count()) await resetBtn.click();
  await page.waitForTimeout(400);
  const afterResetRows = await page.locator("table tbody tr").count();

  let customerCsvFile = null;
  const exportCustomersBtn = page.getByRole("button", { name: /Export customers as CSV/i }).first();
  if (await exportCustomersBtn.count()) {
    const [dl] = await Promise.all([
      page.waitForEvent("download", { timeout: 8000 }),
      exportCustomersBtn.click(),
    ]);
    customerCsvFile = dl.suggestedFilename();
  }
  console.log("1. Customers search/reset/CSV:", { initialRowCount, afterBadSearchRows, afterResetRows, customerCsvFile });

  // 2. City Zones: Check all 5 tabs & Tab 3 Technician Coverage
  await page.goto(`${APP_URL}/#/owner/city-zones`, { waitUntil: "networkidle" });
  await page.waitForTimeout(2000);
  const czTabNames = [
    "1. District Master",
    "2. City Micro-Zones",
    "3. Zone-Based Services",
    "4. Technician District Permissions",
    "5. Spatial Diagnostics & Monitoring",
  ];
  const czTabSummaries = [];
  for (const tName of czTabNames) {
    const btn = page.getByRole("button", { name: new RegExp(tName.replace(".", "\\."), "i") }).first();
    if (await btn.count()) {
      await btn.click();
      await page.waitForTimeout(800);
      const rows = await page.locator("table tbody tr:visible").count();
      czTabSummaries.push({ tab: tName, rows });
    }
  }
  console.log("2. City Zones 5 tabs:", czTabSummaries);

  // 3. Technicians: Check WorkStatusPrerequisitesModal on a technician
  await page.goto(`${APP_URL}/#/owner/admin-management`, { waitUntil: "networkidle" });
  await page.waitForTimeout(2000);
  const techRows = await page.locator("table tbody tr").count();
  let prereqModalText = "";
  const statusMenuBtn = page.locator("table tbody tr").first().locator('button[aria-haspopup="menu"]').first();
  if (await statusMenuBtn.count()) {
    await statusMenuBtn.click();
    await page.waitForTimeout(300);
    const approveItem = page.getByRole("menuitem", { name: /Approve/i }).first();
    if (await approveItem.count()) {
      await approveItem.click();
      await page.waitForTimeout(600);
      prereqModalText = await page.locator('[role="dialog"], [role="alertdialog"]').last().innerText().catch(() => "");
      await page.keyboard.press("Escape");
    }
  }
  console.log("3. Technicians table & WorkStatus modal:", { techRows, prereqModalPreview: prereqModalText.replace(/\s+/g, " ").trim().slice(0, 220) });

  // 4. Scheduling & Dispatch: Check Assign modal fields (without submitting) & Expired bookings across Pool + Bookings
  await page.goto(`${APP_URL}/#/owner/scheduling-ops`, { waitUntil: "networkidle" });
  await page.waitForTimeout(2000);
  const poolRows = await page.locator("table tbody tr").count();
  await page.getByRole("tab", { name: /Bookings/i }).first().click();
  await page.waitForTimeout(1200);
  const bookingsNeedsActionRows = await page.locator("table tbody tr").count();
  // Check Assign button in Bookings or Pool
  let assignModalPreview = "";
  const assignBtn = page.getByRole("button", { name: /^Assign$|^Reassign$/i }).first();
  if (await assignBtn.count()) {
    await assignBtn.click();
    await page.waitForTimeout(1200);
    assignModalPreview = await page.locator('[role="dialog"]').last().innerText().catch(() => "");
    await page.keyboard.press("Escape");
  }
  console.log("4. Scheduling pool/bookings/assign modal:", {
    poolRows,
    bookingsNeedsActionRows,
    assignModalPreview: assignModalPreview.replace(/\s+/g, " ").trim().slice(0, 240),
  });

  // 5. Safe CRUD + Follow-up API Read on Product Category (QA_ prefix)
  const qaCatName = `QA_Test_Cat_${Date.now()}`;
  const qaCatEdited = `${qaCatName}_Edited`;
  await page.goto(`${APP_URL}/#/owner/product-management`, { waitUntil: "networkidle" });
  await page.waitForTimeout(2000);

  const crud = { created: false, apiCreateVerified: false, updated: false, apiUpdateVerified: false, deleted: false, apiDeleteVerified: false };
  const catsTab = page.getByRole("button", { name: /Categories/i }).first();
  if (await catsTab.count()) {
    await catsTab.click();
    await page.waitForTimeout(400);
  }
  const addCatBtn = page.getByRole("button", { name: /Add Product Category|Add Category/i }).first();
  if (await addCatBtn.count()) {
    await addCatBtn.click();
    await page.waitForTimeout(800);
    await page.locator('input[placeholder*="Water Purifiers" i]').fill(qaCatName);
    await page.locator('textarea[placeholder*="Describe what products" i]').fill("QA automated test category description");
    const saveBtn = page.getByRole("button", { name: /Create Product Category|Create Category|Save Category/i }).last();
    await saveBtn.click();
    await page.waitForTimeout(2500);

    const res1 = await fetch(`${API_BASE}/user/getAllcategory?categoryType=product&includeInactive=true`, {
      headers: { Authorization: `Bearer ${authToken}` },
    }).then((r) => r.json());
    const list1 = res1?.result || res1?.categories || res1?.data || [];
    const found1 = Array.isArray(list1) ? list1.find((c) => c.name === qaCatName) : null;
    crud.created = Boolean(found1);
    crud.apiCreateVerified = Boolean(found1?._id);

    if (found1) {
      // Reload or search in Product Management Categories
      await page.waitForTimeout(800);
      const row = page.locator("tr", { hasText: qaCatName }).first();
      if (await row.count()) {
        const editBtn = row.locator("button").first();
        await editBtn.click();
        await page.waitForTimeout(800);
        await page.locator('input[placeholder*="Water Purifiers" i]').fill(qaCatEdited);
        await page.getByRole("button", { name: /Update Product Category|Update Category|Save Changes/i }).last().click();
        await page.waitForTimeout(2500);

        const res2 = await fetch(`${API_BASE}/user/getAllcategory?categoryType=product&includeInactive=true`, {
          headers: { Authorization: `Bearer ${authToken}` },
        }).then((r) => r.json());
        const list2 = res2?.result || res2?.categories || res2?.data || [];
        const found2 = Array.isArray(list2) ? list2.find((c) => c.name === qaCatEdited) : null;
        crud.updated = Boolean(found2);
        crud.apiUpdateVerified = Boolean(found2?._id);

        if (found2) {
          const row2 = page.locator("tr", { hasText: qaCatEdited }).first();
          const delBtn = row2.locator("button").last();
          await delBtn.click();
          await page.waitForTimeout(600);
          const confirmBtn = page.locator('[role="dialog"], [role="alertdialog"]').last().getByRole("button", { name: /Delete|Confirm/i }).last();
          await confirmBtn.click();
          await page.waitForTimeout(2500);

          const res3 = await fetch(`${API_BASE}/user/getAllcategory?categoryType=product&includeInactive=true`, {
            headers: { Authorization: `Bearer ${authToken}` },
          }).then((r) => r.json());
          const list3 = res3?.result || res3?.categories || res3?.data || [];
          const found3 = Array.isArray(list3) ? list3.find((c) => c._id === found2._id) : null;
          crud.deleted = !found3;
          crud.apiDeleteVerified = !found3;
        }
      }
    }
  }
  console.log("5. Safe CRUD + DB API verification:", crud);

  await browser.close();
}

main().catch((e) => {
  console.error("Fatal:", e);
  process.exit(1);
});
