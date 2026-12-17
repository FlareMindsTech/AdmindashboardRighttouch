// Phase 3c: Safe QA_ Product Category CRUD + Follow-Up API Verification
// Usage: QA_OWNER_ID=9898989898 QA_OWNER_PW=... node qa/phase3_crud_only.mjs
import { chromium } from "playwright";

const APP_URL = process.env.QA_APP_URL || "http://localhost:3000";
const API_BASE = (process.env.QA_API_BASE || "https://13.206.118.180").replace(/\/+$/, "") + "/api";
const OWNER_ID = process.env.QA_OWNER_ID;
const OWNER_PW = process.env.QA_OWNER_PW;

async function main() {
  const browser = await chromium.launch({ channel: "chrome", headless: true });
  const context = await browser.newContext({ viewport: { width: 1440, height: 900 } });
  const page = await context.newPage();

  const apiLog = [];
  page.on("response", async (res) => {
    if (res.url().includes("/category") || res.url().includes("/getAllcategory")) {
      let body = "";
      if (res.status() >= 400) {
        body = await res.text().catch(() => "");
      }
      apiLog.push({ method: res.request().method(), url: res.url().replace(/https?:\/\/[^/]+/, ""), status: res.status(), body });
    }
  });

  await page.goto(`${APP_URL}/#/auth/signin`, { waitUntil: "networkidle" });
  await page.locator('input[type="tel"]').fill(OWNER_ID);
  await page.locator('input[placeholder*="password" i]').fill(OWNER_PW);
  await page.getByRole("button", { name: /Sign In to Dashboard/i }).click();
  await page.waitForURL((u) => u.hash.includes("/owner/"), { timeout: 20000 });
  await page.waitForTimeout(1200);
  const authToken = await page.evaluate(() => localStorage.getItem("token"));

  await page.goto(`${APP_URL}/#/owner/product-management`, { waitUntil: "networkidle" });
  await page.waitForTimeout(1800);

  // Ensure Product Categories tab is active
  const catTab = page.getByRole("tab", { name: /Product Categories/i }).first();
  if (await catTab.count()) {
    await catTab.click();
    await page.waitForTimeout(600);
  } else {
    const catBtn = page.locator("button", { hasText: "Product Categories" }).first();
    if (await catBtn.count()) await catBtn.click();
    await page.waitForTimeout(600);
  }

  const qaCatName = "QA Test Category";
  const qaCatEdited = "QA Test Category Edited";
  const crud = { created: false, apiCreateVerified: false, updated: false, apiUpdateVerified: false, deleted: false, apiDeleteVerified: false };

  const addBtn = page.getByRole("button", { name: /Add Product Category/i }).first();
  console.log("Add Product Category button count:", await addBtn.count());
  if (await addBtn.count()) {
    await addBtn.click();
    await page.waitForTimeout(700);
    await page.locator('input[placeholder*="Water Purifiers" i]').fill(qaCatName);
    await page.locator('textarea[placeholder*="Describe what products" i]').fill("QA automated test category description");
    const pngBase64 = "iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAQAAAC1HAwCAAAAC0lEQVR42mNk+A8AAQUBAScY42YAAAAASUVORK5CYII=";
    await page.locator('input[type="file"]').first().setInputFiles({
      name: "qa_pixel.png",
      mimeType: "image/png",
      buffer: Buffer.from(pngBase64, "base64"),
    });
    await page.waitForTimeout(400);
    const createBtn = page.getByRole("button", { name: /Create Product Category/i }).first();
    await createBtn.click();
    await page.waitForTimeout(3000);

    const res1 = await fetch(`${API_BASE}/user/getAllcategory?categoryType=product&includeInactive=true`, {
      headers: { Authorization: `Bearer ${authToken}` },
    }).then((r) => r.json());
    const list1 = res1?.result || res1?.categories || res1?.data || [];
    const found1 = Array.isArray(list1) ? list1.find((c) => c.category === qaCatName || c.name === qaCatName) : null;
    crud.created = Boolean(found1);
    crud.apiCreateVerified = Boolean(found1?._id);

    if (found1) {
      const catTab2 = page.getByRole("tab", { name: /Product Categories/i }).first();
      if (await catTab2.count()) await catTab2.click();
      await page.waitForTimeout(800);

      const row = page.locator("tr", { hasText: qaCatName }).first();
      if (await row.count()) {
        await row.locator("button").first().click();
        await page.waitForTimeout(800);
        await page.locator('input[placeholder*="Water Purifiers" i]').fill(qaCatEdited);
        await page.getByRole("button", { name: /Update Product Category/i }).first().click();
        await page.waitForTimeout(3000);

        const res2 = await fetch(`${API_BASE}/user/getAllcategory?categoryType=product&includeInactive=true`, {
          headers: { Authorization: `Bearer ${authToken}` },
        }).then((r) => r.json());
        const list2 = res2?.result || res2?.categories || res2?.data || [];
        const found2 = Array.isArray(list2) ? list2.find((c) => c.category === qaCatEdited || c.name === qaCatEdited) : null;
        crud.updated = Boolean(found2);
        crud.apiUpdateVerified = Boolean(found2?._id);

        if (found2) {
          const row2 = page.locator("tr", { hasText: qaCatEdited }).first();
          await row2.locator("button").last().click();
          await page.waitForTimeout(600);
          const confirmBtn = page.locator('[role="dialog"], [role="alertdialog"]').last().getByRole("button", { name: /Delete|Confirm/i }).last();
          await confirmBtn.click();
          await page.waitForTimeout(3000);

          const res3 = await fetch(`${API_BASE}/user/getAllcategory?categoryType=product&includeInactive=true`, {
            headers: { Authorization: `Bearer ${authToken}` },
          }).then((r) => r.json());
          const list3 = res3?.result || res3?.categories || res3?.data || [];
          const found3 = Array.isArray(list3) ? list3.find((c) => c._id === found2._id) : null;
          crud.deleted = !found3;
          crud.apiDeleteVerified = !found3;
        }
      } else {
        console.log("Row not found in table after create!");
      }
    }
  }
  console.log("CRUD result:", crud);
  console.log("Category API calls:", apiLog);
  await browser.close();
}

main().catch((e) => {
  console.error("Fatal:", e);
  process.exit(1);
});
