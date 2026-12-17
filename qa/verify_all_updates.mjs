// Verify all recent changes in browser:
// 1. Revenue & Bookings card has no inner Today/7D/30D pill toggle (only 1 global toggle on Today page).
// 2. Owner-only Settings page at bottom under "Settings & Access" -> Full Database ZIP download modal + wrong-password session safety.
// 3. Styled .xlsx exports across Customers, Complaints, Ratings & Reviews, Scheduling & Dispatch, City Zones, Admin Payments.
import fs from "fs";
import http from "http";
import path from "path";
import { chromium } from "playwright";

const APP_URL = process.env.QA_APP_URL || "http://localhost:3000";
const OWNER_ID = process.env.QA_OWNER_ID;
const OWNER_PW = process.env.QA_OWNER_PW;

const MIME_TYPES = {
  ".html": "text/html; charset=utf-8",
  ".js": "application/javascript; charset=utf-8",
  ".css": "text/css; charset=utf-8",
  ".json": "application/json; charset=utf-8",
  ".png": "image/png",
  ".jpg": "image/jpeg",
  ".svg": "image/svg+xml",
  ".ico": "image/x-icon",
  ".woff2": "font/woff2",
};

function startBuildServer(buildDir, port = 3000) {
  const indexHtml = fs.readFileSync(path.join(buildDir, "index.html"));
  const server = http.createServer((req, res) => {
    const cleanUrl = (req.url || "/").split("?")[0];
    const relPath = cleanUrl === "/" ? "index.html" : cleanUrl.replace(/^\/+/, "");
    let filePath = path.join(buildDir, relPath);
    if (!fs.existsSync(filePath) || fs.statSync(filePath).isDirectory()) {
      res.writeHead(200, { "Content-Type": "text/html; charset=utf-8" });
      res.end(indexHtml);
      return;
    }
    const ext = path.extname(filePath).toLowerCase();
    res.writeHead(200, { "Content-Type": MIME_TYPES[ext] || "application/octet-stream" });
    fs.createReadStream(filePath).pipe(res);
  });
  return new Promise((resolve) => server.listen(port, "127.0.0.1", () => resolve(server)));
}

const extractZipEntries = (bytes) => {
  const view = new DataView(bytes.buffer, bytes.byteOffset, bytes.byteLength);
  const entries = {};
  let offset = 0;
  while (offset + 4 <= bytes.length) {
    const sig = view.getUint32(offset, true);
    if (sig !== 0x04034b50) break;
    const compSize = view.getUint32(offset + 18, true);
    const nameLen = view.getUint16(offset + 26, true);
    const extraLen = view.getUint16(offset + 28, true);
    const nameStart = offset + 30;
    const dataStart = nameStart + nameLen + extraLen;
    const name = Buffer.from(bytes.subarray(nameStart, nameStart + nameLen)).toString("utf8");
    const data = Buffer.from(bytes.subarray(dataStart, dataStart + compSize)).toString("utf8");
    entries[name] = data;
    offset = dataStart + compSize;
  }
  return entries;
};

async function verifyDownload(page, label, triggerFn) {
  const dlPromise = page.waitForEvent("download", { timeout: 15000 });
  await triggerFn();
  const download = await dlPromise;
  const filename = download.suggestedFilename();
  const tmpPath = await download.path();
  const bytes = new Uint8Array(fs.readFileSync(tmpPath));
  if (bytes[0] !== 0x50 || bytes[1] !== 0x4b) {
    throw new Error(`${label}: ${filename} is not a valid PKZIP (.xlsx/.zip) file`);
  }
  const entries = extractZipEntries(bytes);
  if (filename.endsWith(".xlsx")) {
    const styles = entries["xl/styles.xml"] || "";
    const sheet = entries["xl/worksheets/sheet1.xml"] || "";
    const widths = [...sheet.matchAll(/width="(\d+)"/g)].map((m) => Number(m[1]));
    const minWidth = widths.length ? Math.min(...widths) : 0;
    if (!styles.includes("FF0F766E") || !styles.includes("<b/>")) {
      throw new Error(`${label}: missing teal bold header styles in xl/styles.xml`);
    }
    if (!sheet.includes('ht="30"') || !sheet.includes('ht="22"') || minWidth < 15) {
      throw new Error(`${label}: invalid spacing/widths in sheet1.xml (minWidth=${minWidth})`);
    }
    return { label, filename, size: bytes.length, cols: widths.length, minWidth, maxWidth: Math.max(...widths) };
  }
  return { label, filename, size: bytes.length, entries: Object.keys(entries) };
}

async function main() {
  const server = process.env.QA_SERVE_BUILD ? await startBuildServer(path.resolve("build"), 3000) : null;
  const targetUrl = server ? "http://localhost:3000" : APP_URL;
  const browser = await chromium.launch({ channel: "chrome", headless: true });
  const context = await browser.newContext({
    viewport: { width: 1440, height: 900 },
    acceptDownloads: true,
    ignoreHTTPSErrors: true,
  });
  const page = await context.newPage();

  const pageErrors = [];
  page.on("pageerror", (e) => pageErrors.push(e.message));
  page.on("console", (msg) => {
    if (msg.type() === "error") console.log("BROWSER_CONSOLE_ERR:", msg.text());
  });

  await page.goto(`${targetUrl}/#/auth/signin`, { waitUntil: "networkidle" });
  await page.locator('input[type="tel"]').fill(OWNER_ID);
  await page.locator('input[placeholder*="password" i]').fill(OWNER_PW);
  await page.getByRole("button", { name: /Sign In to Dashboard/i }).click();
  await page.waitForFunction(() => window.location.hash.includes("/owner/dashboard"), { timeout: 25000 });
  await page.waitForTimeout(2500);

  // 1. Check Today page: only 1 Today button (no inner chart card Today/7D/30D pill toggle)
  const todayBtnCount = await page.getByRole("button", { name: /^Today$/i }).count();
  const btn7dCount = await page.getByRole("button", { name: /^7D$/i }).count();
  const btn30dCount = await page.getByRole("button", { name: /^30D$/i }).count();
  if (todayBtnCount !== 1 || btn7dCount !== 1 || btn30dCount !== 1) {
    throw new Error(`Expected exactly 1 global Today/7D/30D toggle; got Today=${todayBtnCount}, 7D=${btn7dCount}, 30D=${btn30dCount}`);
  }
  console.log("CHECK 1 PASS - Single Today/7D/30D filter:", { todayBtnCount, btn7dCount, btn30dCount });

  // 2. Check Sidebar "Settings" under "Settings & Access" and Database Download UI
  const settingsLink = page.locator('a[href*="/owner/settings"]').first();
  await settingsLink.waitFor({ state: "visible", timeout: 10000 });
  await settingsLink.click();
  await page.waitForFunction(() => window.location.hash.includes("/owner/settings"), { timeout: 10000 });
  await page.waitForTimeout(600);

  // Intercept /api/admin/export/database to test 401 session safety and 200 ZIP download without needing live server deploy first
  let exportAttempt = 0;
  await page.route("**/api/admin/export/database", async (route) => {
    exportAttempt += 1;
    const reqBody = route.request().postDataJSON();
    if (reqBody?.password === "wrongpass") {
      await route.fulfill({
        status: 401,
        contentType: "application/json",
        body: JSON.stringify({
          success: false,
          code: "INVALID_PASSWORD",
          message: "Invalid password",
        }),
      });
      return;
    }
    // Minimal PKZIP payload matching PK\x03\x04
    const fakeZip = Buffer.from([0x50, 0x4b, 0x05, 0x06, ...new Array(18).fill(0)]);
    await route.fulfill({
      status: 200,
      headers: {
        "Content-Type": "application/zip",
        "Content-Disposition": 'attachment; filename="righttouch-db-export-test.zip"',
        "Access-Control-Expose-Headers": "Content-Disposition",
      },
      body: fakeZip,
    });
  });

  await page.getByRole("button", { name: /^Download Database$/i }).click();
  const pwInput = page.locator('input[placeholder="Enter your Owner password"]');
  await pwInput.waitFor({ state: "visible" });
  await pwInput.fill("wrongpass");
  await page.getByRole("button", { name: /Confirm & Download/i }).click();
  await page.getByText(/Invalid password/i).waitFor({ state: "visible", timeout: 5000 });
  // Ensure wrong password did NOT log Owner out!
  if (!page.url().includes("/owner/settings")) {
    throw new Error(`Session expired on wrong password! URL=${page.url()}`);
  }
  console.log("CHECK 2A PASS - Wrong password stays logged in & shows inline error");

  await pwInput.fill(OWNER_PW);
  const dbDlPromise = page.waitForEvent("download", { timeout: 10000 });
  await page.getByRole("button", { name: /Confirm & Download/i }).click();
  const dbDl = await dbDlPromise;
  console.log("CHECK 2B PASS - Database ZIP download triggered:", dbDl.suggestedFilename());
  await page.unroute("**/api/admin/export/database");

  // 3. Verify Excel (.xlsx) exports on key admin tables
  const exportResults = [];
  const targets = [
    { label: "Customers", path: "#/owner/user-management", btn: /Export.*Excel/i },
    { label: "Complaints", path: "#/owner/complaints", btn: /Export.*Excel/i },
    { label: "Ratings & Reviews", path: "#/owner/reports-ratings", btn: /Export.*Excel/i },
    { label: "Scheduling & Dispatch", path: "#/owner/scheduling-ops", btn: /Export.*Excel/i },
    { label: "City Zones", path: "#/owner/city-zones", btn: /Export.*Excel/i },
    { label: "Admin Payments", path: "#/owner/admin-payments", btn: /Export.*Excel/i },
  ];

  for (const target of targets) {
    console.log("Testing export on:", target.label);
    await page.goto(`${targetUrl}/${target.path}`, { waitUntil: "networkidle" });
    await page.waitForTimeout(2200);
    const btn = page.getByRole("button", { name: target.btn }).first();
    await btn.waitFor({ state: "visible", timeout: 10000 });
    const disabled = await btn.isDisabled();
    if (disabled) {
      const skipped = { label: target.label, status: "SKIPPED_EMPTY" };
      exportResults.push(skipped);
      console.log("  ->", JSON.stringify(skipped));
      continue;
    }
    const res = await verifyDownload(page, target.label, () => btn.click());
    const passed = { status: "PASS", ...res };
    exportResults.push(passed);
    console.log("  ->", JSON.stringify(passed));
  }

  console.log("CHECK 3 - Excel Exports:", JSON.stringify(exportResults, null, 2));
  if (pageErrors.length) {
    throw new Error(`Uncaught page errors: ${pageErrors.join("; ")}`);
  }

  await browser.close();
  if (server) server.close();
}

main().catch((err) => {
  console.error("VERIFY FAILED:", err);
  process.exit(1);
});
