# RightTouch Admin Dashboard — QA & Security Report (Phase 6)

**Date:** 2026-12-16  
**Target Frontend:** `http://localhost:3000` (`c:\flareminds\RightTouch\AdmindashboardRighttouch`)  
**Target API:** `https://13.206.118.180/api` (account tested: Owner mobile `9898989898`, user `"QA LimitedAdmin"`)  
**Mode:** TEST ONLY (no application source files modified; test scripts & evidence under `/qa`)  
**Inventory:** [qa/INVENTORY.md](file:///c:/flareminds/RightTouch/AdmindashboardRighttouch/qa/INVENTORY.md)

---

## 1. Verdict: **DO NOT SHIP**

**Reason:** A core Owner page (`Finance Tracking`) crashes immediately on load into `ErrorBoundary` due to rendering a raw customer object as a React child; five deployed-API endpoints (`GET /api/admin/overview`, `GET /api/admin/insights`, `GET /api/admin/technician-skill-requests`, `GET /api/technician/kyc/bank-change-requests`, `GET /api/admin/settings/support-contacts`) fail with `404`/`400`; backend logout does not revoke active JWT access tokens; malformed login payloads (`$ne`, wrong types) and invalid user IDs trigger `500` server errors; and several functional bugs exist in Scheduling/Dispatch, Technician Coverage validation, and mobile responsiveness.

---

## 2. Summary Counts

| Status | Count |
| --- | ---: |
| **PASS** | 18 |
| **FAIL** | 18 |
| **BLOCKED** | 2 |
| **NOT TESTED** | 1 |
| **Total** | **39** |

---

## 3. Phase 1 Gate — Build & Boot Commands

| Step | Command | Exit Code | Result |
| --- | --- | ---: | --- |
| ESLint errors | `npx eslint src --ext .js,.jsx --quiet` | `0` | 0 errors (pre-existing warnings exist under `npm run lint:check`) |
| Unit tests | `$env:CI='true'; npx react-scripts test --watchAll=false` | `0` | 3 suites passed, 33/33 tests passed (`apiConfig.test.js`, `accessPolicy.test.js`, `exportCsv.test.js`) |
| Production build | `npm run build` | `0` | `Compiled successfully.` + `gulp licenses` finished |
| Frontend & API boot | `netstat -ano \| Select-String ":3000\s"` + live HTTPS checks | `0` | `:3000` listening; `https://13.206.118.180/api` reachable |

---

## 4. Coverage Table

| # | Item | Test | Expected | Actual | Status | Evidence |
| --- | --- | --- | --- | --- | --- | --- |
| 1 | ESLint (`src`) | `npx eslint src --ext .js,.jsx --quiet` | 0 errors | Exit code `0`, 0 errors | **PASS** | Phase 1 CLI run |
| 2 | Unit tests | `CI=true npx react-scripts test --watchAll=false` | All suites pass | 3 suites, 33/33 tests passed | **PASS** | Phase 1 CLI run |
| 3 | Production build | `npm run build` | Bundle compiles | Exit code `0`, `Compiled successfully.` | **PASS** | Phase 1 CLI run |
| 4 | Frontend & API boot | Port `3000` + HTTPS API reachability | Both reachable | `:3000` LISTENING; API responds over HTTPS | **PASS** | `netstat` + `phase2_auth_api_test.mjs` |
| 5 | Invalid / empty login UI | Submit empty form & wrong password in Chrome | Validation + error toast; stays on `/auth/signin` | HTML5 required prompt; wrong password returned `401` + error toast | **PASS** | `phase2_browser_auth.mjs` |
| 6 | Login rate limit & enumeration | 5 rapid failed logins on dummy phone + wrong pw headers | Strict login rate limit & generic auth error | `ratelimit-limit: 100;w=900`; returns `404 USER_NOT_FOUND` vs `401 INVALID_CREDENTIALS` | **FAIL** | `phase2_auth_api_test.mjs` |
| 7 | Valid Owner login & secret safety | `POST /api/user/login/owner` + `GET /api/user/me` | `200`, JWT returned, no password leaked | `200`, JWT (`1.00h` TTL), `password` absent in responses | **PASS** | `phase2_auth_api_test.mjs` |
| 8 | Unauth redirect return-to | Visit `/#/owner/complaints` logged out, then sign in | Redirect to `/#/auth/signin`, return to `/#/owner/complaints` | Sets `rt_return_to=/owner/complaints`, but login lands on `/#/owner/dashboard` | **FAIL** | `phase2_browser_auth.mjs` + `SignIn.js:69,244` |
| 9 | Token refresh | `POST /api/user/auth/refresh` | `200` with fresh token pair | `200` with `token`, `refresh_token`, `refreshToken`, `expires_in` | **PASS** | `phase2_auth_api_test.mjs` |
| 10 | Tampered / malformed token | Tamper stored JWT + reload `/#/owner/dashboard` | `/user/me` `401`, clear storage, redirect to signin | `/user/me` returned `401`, tokens cleared, redirected to `/#/auth/signin` | **PASS** | `phase2_browser_auth.mjs` |
| 11 | Logout & token revocation | `POST /api/user/auth/logout` then reuse old JWT on `/user/me` | Browser cleared AND backend rejects old JWT (`401`) | Browser clears storage & redirects, but backend `GET /user/me` still returns `200` | **FAIL** | `phase2_auth_api_test.mjs` + `phase2_browser_auth.mjs` |
| 12 | Admin API unauthenticated matrix | Call 57 GET endpoints with no token | Admin endpoints reject (`401`/`403`) | 55/57 returned `401`; `/user/getProduct` & `/user/getAllcategory` returned `200` (public catalog) | **PASS** | `phase2_auth_api_test.mjs` |
| 13 | Normal-user token & restricted Admin IDOR | Call admin APIs as customer & cross-district admin | `403` / district isolation enforced | No customer or restricted-admin credentials provided | **BLOCKED** | Blocked on test credentials |
| 14 | Today (`/owner/dashboard`) | Load page, switch `Today`/`7D`/`30D`, inspect KPIs | Overview API `200`, KPIs populated | `GET /api/admin/overview?range=today` returns `404 Route not found`; KPIs show `0`; chart legend overlaps | **FAIL** | `phase3_functional.mjs` + `qa/screenshots/today_1440.png` |
| 15 | Insights (`/owner/insights`) | Load Insights page & inspect charts/tables | `GET /api/admin/insights` `200` | `GET /api/admin/insights?range=7d` returns `404 Route not found` | **FAIL** | `phase2_auth_api_test.mjs` + `phase3_functional.mjs` |
| 16 | Customers (`/owner/user-management`) | Load, search, reset, export CSV, inspect 6 360° drawer tabs | `200`, CSV downloads, drawer tabs load | Search filtered 2->1->2, downloaded `customers_2026-12-16.csv`, 6 drawer tabs had 0 API errors | **PASS** | `phase3_functional.mjs` + `phase3_crud_and_extras.mjs` |
| 17 | Complaints (`/owner/complaints`) | Load page, 7 tabs, filters | `200`, no crash or API errors | Loaded cleanly (`0` API/page errors) | **PASS** | `phase3_functional.mjs` |
| 18 | Cancellations & Refunds (`/owner/cancellation-management`) | Inspect Policy Editor & tabs | Instant/Scheduled customer & technician rules | `Instant jobs` & `Scheduled jobs` customer rules work; no technician cancellation rules section | **FAIL** | `phase3_functional.mjs` + `CancellationManagement.js:90-197` |
| 19 | Ratings & Reviews (`/owner/reports-ratings`) | Load KPIs, filters, table | `200`, no errors | Loaded cleanly (`0` API/page errors) | **PASS** | `phase3_functional.mjs` |
| 20 | Care Inbox (`/owner/technician-care`) | Load & click all 5 tabs | All 5 queue tabs load `200` | `overview` `404`; `Skill requests` tab `404`; `Bank changes` tab `400 Invalid Technician ID` | **FAIL** | `phase3_functional.mjs` |
| 21 | Technicians (`/owner/admin-management`) | Load, check 5 gates modal & 360° drawer tabs | 5 gates + coverage + tabs work cleanly | `WorkStatusPrerequisitesModal` enforces 4 gates, but `getTechnicianApprovedDistricts` falls back to registration district; drawer `Reviews` `404` & `Requests` `400`/`404` | **FAIL** | `phase3_functional.mjs`, `phase3_crud_and_extras.mjs`, `AdminManagement.js:517-531` |
| 22 | Skill Requests (`/owner/skill-requests`) | Load standalone page | `200` list + consistent admin access policy | `GET /api/admin/technician-skill-requests` returns `404`; `OWNER_ONLY_PATHS` conflicts with `ADMIN_PERMISSION_MODULES` | **FAIL** | `phase3_functional.mjs` + `accessPolicy.js:21,48` |
| 23 | Bank Change Requests (`/owner/bank-change-requests`) | Load standalone page | `200` list | `GET /api/technician/kyc/bank-change-requests?status=pending` returns `400 Invalid Technician ID` | **FAIL** | `phase3_functional.mjs` |
| 24 | Pay to Technician (`/owner/technician-payouts`) | Load queue, wallets, transactions, penalty policy | `200`, no errors at desktop | Loaded cleanly (`0` API/page errors at 1440px) | **PASS** | `phase3_functional.mjs` |
| 25 | Scheduling & Dispatch (`/owner/scheduling-ops`, `/owner/dispatch-ops`) | Deep-link `?assignment=unassigned`, inspect tabs, filters, Assign modal | Opens Bookings tab, date/time filters, clean reassign callback | Deep-link stays on `Scheduled Pool` tab; no date/time filter; `EmergencyReassignModal` passed `onSuccess` instead of `onReassignSuccess`; duplicate `Expired` labels | **FAIL** | `phase3_functional.mjs`, `SchedulingOps.js:313-321,2450`, `BookingDetailDrawer.js:1296-1394,2238` |
| 26 | City Zones (`/owner/city-zones`, `create-district`, `create-zone`) | Load all 5 tabs & creation pages | Only approved technician coverage shown; clean permissions | All 5 tabs render, but Tab 4 shows all 3 technicians (not approved-only) and `All 38 TN Districts` button renders for non-owners | **FAIL** | `phase3_crud_and_extras.mjs` + `CityZones.js:823-832,5004` |
| 27 | Product Management & Safe `QA_` CRUD + `product-insights` | Create `QA Test Category` w/ image, verify API, Edit, verify API, Delete, verify API | Full CRUD reflected in follow-up API reads | `POST /user/category` `201`, `upload-image` `200`, `PUT` `200`, `DELETE` `200` verified via `GET /user/getAllcategory` | **PASS** | `phase3_crud_only.mjs` + `cleanup_qa_cat.mjs` |
| 28 | Service Management (`/owner/service-management`) | Load catalog & tabs | `200`, no errors | Loaded cleanly (`0` API/page errors) | **PASS** | `phase3_functional.mjs` |
| 29 | Finance Tracking (`/owner/finance-tracking`) | Navigate to `/#/owner/finance-tracking` | Renders finance breakdown & ledger | Crashes into `ErrorBoundary` (`"This view encountered an error"` + Webpack error overlay) | **FAIL** | `phase3_functional.mjs` + `FinanceTracking.js:1141-1148` |
| 30 | Commission, Rewards, Admin Payments, Permissions, Credentials, Profile, AccessDenied | Route sweep across all 7 modules + unknown route | Render cleanly, unknown route -> `/access-denied` | All 8 routes loaded with `0` API/page errors | **PASS** | `phase3_functional.mjs` |
| 31 | Support Contacts (`/owner/support-contacts`) | Load support contact settings | `GET /api/admin/settings/support-contacts` `200` | `404 Route not found` | **FAIL** | `phase3_functional.mjs` |
| 32 | NoSQL / wrong-type login injection | `POST /user/login/owner` with `{$ne: null}` & boolean | `400 VALIDATION_ERROR` | `500 SERVER_ERROR`: `(identifier \|\| mobileNumber)?.trim is not function` | **FAIL** | `phase4_negative_edge.mjs` |
| 33 | Invalid ObjectId handling | `GET /user/users/user/invalid-id` | `400` validation error | `500` exposing Mongoose `CastError` for model `"User"` | **FAIL** | `phase4_negative_edge.mjs` |
| 34 | XSS/SQLi search & double-submit login | `<img onerror=alert(1)>` + 500 chars; rapid double-click Sign In | Escaped, no dialog, single login request | `dialogTriggered=false`, `hasCrash=false`, `loginCallCount=1` | **PASS** | `phase4_negative_edge.mjs` |
| 35 | Empty list, slow network & API 500 states | Mock `[]` on Customers/Complaints & 1.2s `500` on Complaints | Clear loading, empty, and error states | `Customers` `[]` lacked clear empty-state text; `Complaints` 500 showed no inline persistent error alert | **FAIL** | `phase4_negative_edge.mjs` |
| 36 | Responsive widths (`360`, `768`, `1440`) | Measure horizontal overflow across 9 key pages | `0px` overflow across all widths | 8/9 pages `0px`; `Pay to Technician` overflows `#main-panel` by `456px` at `360px` & `56px` at `768px` | **FAIL** | `phase5_ui.mjs` + `qa/phase5_results.json` |
| 37 | Keyboard navigation | `Tab` -> `Enter` Skip link, `Ctrl+B`, `Ctrl+K` / `Esc` | Focus jumps to `#main-content`, sidebar & palette toggle | `focusedIdAfterSkip="main-content"`, `sidebarCollapseToggleWorked=true`, palette opens & closes | **PASS** | `phase5_ui.mjs` |
| 38 | Live payment/payout/email/SMS/push flows | Trigger Razorpay/bank transfers/notifications | Real external side effects | Excluded by QA safety rule (no real payments/SMS/email/push) | **NOT TESTED** | Safety constraint |
| 39 | Backend repo routes & direct DB inspection | Inspect backend router source & MongoDB directly | Complete backend route list + DB verification | Backend repo `RighttouchServerNew` & DB not in workspace (verified via API reads instead) | **BLOCKED** | Workspace scope |

---

## 5. Bugs (Sorted Critical > High > Medium > Low)

### Critical

1. **BUG-01 | `src/views/Dashboard/FinanceTracking.js:1140-1149` — Page crashes into `ErrorBoundary` on load**
   - **Repro:** Log in as Owner -> navigate to `/#/owner/finance-tracking`.
   - **Evidence:** `phase3_functional.mjs` recorded `heading="This view encountered an error"`, `crash=true`, `overlay=true`, `pageErrs`: `Objects are not valid as a React child (found: object with keys {id, name, mobile, email})`. In `FinanceTracking.js:1141-1144`, `item.customer` is an object `{id, name, mobile, email}`, so `label={item.customerName || item.customer}` passes an object directly into `<RecordLink>`. (Note: line `1181` should also guard `item.technician` if ever returned as an object.)
   - **Proposed Fix:** Extract string safely: `const customerLabel = typeof item.customer === "object" ? item.customer?.name || item.customer?.mobile || "Customer" : item.customer;` and pass `item.customerName || customerLabel` (and `id={item.customerId?._id || item.customerId || item.customer?.id}`).

2. **BUG-02 | Backend Auth (`POST /api/user/auth/logout`, `GET /api/user/me`) — JWT access token remains valid after logout**
   - **Repro:** Call `POST /api/user/login/owner` -> call `POST /api/user/auth/logout` with the Bearer token (`200`) -> call `GET /api/user/me` with the exact same access token.
   - **Evidence:** `phase2_auth_api_test.mjs`: `POST /user/auth/logout: 200` followed by `GET /user/me with old access token after logout: 200 {"success":true,...,"role":"Owner"}`. A stolen access token stays valid up to its 1-hour TTL.
   - **Proposed Fix:** Increment `user.tokenVersion` (already present in JWT claims!) or revoke `sid` on `/user/auth/logout`, and check `tokenVersion`/`sid` in auth middleware.

3. **BUG-03 | Backend Endpoints Missing / Misrouted (`404` / `400`) — Breaks Today, Insights, Care Inbox, Skill Requests, Bank Change Requests, Support Contacts (Matches Friend's ODT Report)**
   - **Repro:** Log in as Owner and visit `#/owner/dashboard`, `#/owner/insights`, `#/owner/technician-care`, `#/owner/skill-requests`, `#/owner/bank-change-requests`, `#/owner/support-contacts`, or Technician 360 `Reviews`/`Requests` tabs.
   - **Evidence:**
     - `GET /api/admin/overview?range=today` -> `404 Route not found` (Today banner shows `"Route not found"`, Needs Attention & Health cards stay `0`, Sidebar queue badges missing)
     - `GET /api/admin/insights?range=7d` -> `404 Route not found`
     - `GET /api/admin/technician-skill-requests?page=1&limit=10` -> `404 Route not found` (ODT: *"Skill Request - show this page as error"*)
     - `GET /api/technician/kyc/bank-change-requests?status=pending` -> `400 Invalid Technician ID` (Express matches `/technician/kyc/:technicianId` before `/technician/kyc/bank-change-requests`)
     - `GET /api/admin/settings/support-contacts` -> `404 Route not found`
     - `GET /api/user/getAllRatings?technicianId=...` -> `404` on Technician 360 `Reviews` tab when technician has no ratings
   - **Proposed Fix:** Deploy `RighttouchServerNew` routes (`/admin/overview`, `/admin/insights`, `/admin/technician-skill-requests`, `/admin/settings/support-contacts`), register `/technician/kyc/bank-change-requests` *before* `/technician/kyc/:technicianId`, and return `200 { ratings: [] }` instead of `404` for empty technician ratings.

### High

4. **BUG-04 | Backend Login (`POST /api/user/login/owner`) — Unhandled 500 TypeError on NoSQL `$ne` / non-string `identifier`**
   - **Repro:** `POST /api/user/login/owner` with `{"identifier":{"$ne":null},"password":{"$ne":null},"role":"Owner"}` or boolean `identifier: true`.
   - **Evidence:** `phase4_negative_edge.mjs`: `status=500 | {"success":false,"message":"(identifier || mobileNumber)?.trim is not function","result":{},"code":"SERVER_ERROR"}`.
   - **Proposed Fix:** Validate `typeof identifier === "string"` (and `typeof password === "string"`) at the start of the login controller and return `400 VALIDATION_ERROR`.

5. **BUG-05 | Backend Users (`GET /api/user/users/user/:id`) — Raw Mongoose `CastError` 500 leak on invalid ID**
   - **Repro:** `GET /api/user/users/user/invalid-id` with Owner Bearer token.
   - **Evidence:** `phase4_negative_edge.mjs`: `status=500 | {"success":false,"message":"Cast to ObjectId failed for value \"invalid-id\" (type string) at path \"_id\" for model \"User\"","result":{}}`.
   - **Proposed Fix:** Validate `mongoose.Types.ObjectId.isValid(id)` in the controller and return `400` without leaking internal schema/model details.

6. **BUG-06 | `src/views/Dashboard/SchedulingOps.js:2450-2455` & `src/components/Scheduling/BookingDetailDrawer.js:2238-2243` — Emergency Reassign passes wrong callback prop (`onSuccess` vs `onReassignSuccess`)**
   - **Repro:** Trigger emergency reassign from `Scheduling & Dispatch` -> `Bookings` tab or `BookingDetailDrawer` (`EmergencyReassignModal.js:130` invokes `onReassignSuccess`, not `onSuccess`).
   - **Evidence:** Code inspection verified in `EmergencyReassignModal.js:126-131` vs `SchedulingOps.js:2450-2455` and `BookingDetailDrawer.js:2238-2243` (contrast with `ScheduledJobPoolTab.js:1390`, which correctly passes `onReassignSuccess`). Also matches ODT item *"Fix the error that occurs when reassigning bookings"*.
   - **Proposed Fix:** Pass `onReassignSuccess={...}` in both `SchedulingOps.js` and `BookingDetailDrawer.js`.

7. **BUG-07 | `src/views/Dashboard/SchedulingOps.js:313-321` — Deep-links `?assignment=unassigned` and `?hasNoShow=true` from Today fail to switch to Bookings tab**
   - **Repro:** Click `Bookings waiting for a technician` (`Dashboard.js:432`) or `Failed / no-show today` (`Dashboard.js:443`) -> lands on `/#/owner/scheduling-ops?assignment=unassigned`.
   - **Evidence:** `phase3_functional.mjs`: `activeTabOnUnassigned = ["Scheduled Pool", "All\n3"]`. `SchedulingOps.js:313-321` sets `bookingScope`/`bookingStatusFilter` without calling `setActiveMainTab(1)`. Also matches ODT *"Fix the Needs Attention section / card filter"*.
   - **Proposed Fix:** Call `setActiveMainTab(1)` inside the `?assignment=` / `?hasNoShow=` effect in `SchedulingOps.js` (and `setActiveMainTab(1)` or `2` as appropriate).

8. **BUG-08 | `src/views/Dashboard/AdminManagement.js:517-531` — Coverage Gate 4 falls back to registration district fields**
   - **Repro:** Inspect a technician who has `tech.district` / `tech.profile.district` / `tech.address.district` set from registration but no explicit `enabledDistrictIds` / `allowedCityIds`.
   - **Evidence:** `AdminManagement.js:517-531` (`getTechnicianApprovedDistricts`) includes `tech.districtId`, `tech.district`, `tech.operationalCityId`, `tech.profile?.district`, and `tech.address?.district`, contradicting line `585-586` (*"registration district metadata never grants dispatch coverage"*). This allows unapproved technicians to pass Gate 4 in `WorkStatusPrerequisitesModal.js:71-83`. Also matches ODT *"Technicians: coverage area validation"*.
   - **Proposed Fix:** Derive approved dispatch coverage exclusively from explicit admin-approved fields (`enabledDistrictIds`, `allowedCityIds`, `enabled` entries in `districts`), separate from registration address display.

9. **BUG-09 | `src/views/Pages/SignIn.js:67-73, 244` — `rt_return_to` redirect lost on login**
   - **Repro:** While logged out, open `/#/owner/complaints` -> redirected to `/#/auth/signin` (`rt_return_to="/owner/complaints"` stored) -> sign in.
   - **Evidence:** `phase2_browser_auth.mjs`: `returnToAfterRedirect: '/owner/complaints'`, `postLoginUrl: 'http://localhost:3000/#/owner/dashboard'`, `returnToLeft: null`. Both `useEffect` (`SignIn.js:69`) and `handleLogin` (`SignIn.js:244`) call `takeReturnPath()` which deletes the key on first read.
   - **Proposed Fix:** Read and clear `rt_return_to` in a single place (only inside `handleLogin`, or pass it once before navigating).

### Medium

10. **BUG-10 | `src/config/accessPolicy.js:14, 21` vs `src/routes.js:150-158, 244-253` — `OWNER_ONLY_PATHS` contradicts `ADMIN_PERMISSION_MODULES` for `/skill-requests` & `/admin-payments`**
    - **Repro:** Inspect `canAccessPath(adminWithManageSkills, "/skill-requests")` vs `canAccessRoute(...)`.
    - **Evidence:** `accessPolicy.js:21` puts `"/skill-requests"` in `OWNER_ONLY_PATHS`, hiding it from non-owner Admins in `Sidebar.js:152` and `TechnicianCare.js:68`, even though `ADMIN_PERMISSION_MODULES` (`accessPolicy.js:48`) and `routes.js:150-158` assign it to Admins with `technicians:manage_skills`.
    - **Proposed Fix:** Remove `"/skill-requests"` (and align `"/admin-payments"`) from `OWNER_ONLY_PATHS` or restrict `routes.js` consistently.

11. **BUG-11 | `src/views/Dashboard/SkillRequests.js:97` — Pagination total ignores nested `result.total` / `pagination.total`**
    - **Repro:** Load `SkillRequests` when backend returns `{ result: { requests: [...], total: 25 } }`.
    - **Evidence:** `SkillRequests.js:97` reads only root `data?.total`, falling back to `nextRows.length` (`<= 10`), capping `totalPages` at `1`.
    - **Proposed Fix:** Read `data?.total ?? data?.result?.total ?? data?.pagination?.total ?? nextRows.length`.

12. **BUG-12 | `src/views/Dashboard/TechnicianPayouts.js` — Horizontal overflow at 360px and 768px**
    - **Repro:** Open `/#/owner/technician-payouts` at `360x800` and `768x800`.
    - **Evidence:** `phase5_ui.mjs` / `qa/phase5_results.json`: `mainPanelOverflowX = 456px` at `360px` and `56px` at `768px`.
    - **Proposed Fix:** Add `minW={0}` / `overflowX="auto"` wrappers around the payout table/filter toolbars and responsive `flexWrap="wrap"` on action bars.

13. **BUG-13 | `src/views/Dashboard/SchedulingOps.js:1479-1548` & `ScheduledJobPoolTab.js:550-650` — Missing date/time filter & Follow-Up/Bookings feature gaps (ODT)**
    - **Repro:** Open `Scheduling & Dispatch` -> `Bookings` -> click `More Filters`.
    - **Evidence:** `phase3_functional.mjs`: `moreFiltersText` only contains `District` and `Sort Order` (`No date/time range picker`). Additionally:
      - `BookingDetailDrawer.js:1296-1394` renders `"Expired"` 3 times in overview/header, and `SchedulingOps.js:1835-1884` renders `"Expired"` in both `STATUS & NEXT STEP` and `TECHNICIAN` columns (ODT: *"Remove the duplicate Expired status from the sidebar"*).
      - `EligibleTechniciansDiscoveryModal.js:454-462` shows full booking details and optional audit trail reason input (ODT: simplify modal & audit trail).
      - `ScheduledJobPoolTab.js` still includes `Add follow-up note` & Pool Metrics popover (ODT: *"Remove Follow-Up and Archive options / Pool metrics"*).
    - **Proposed Fix:** Add date/time range inputs to `SchedulingOps`, deduplicate `Expired` badges in `BookingDetailDrawer`/`SchedulingOps`, and align Follow-Up/Archive/Modal fields with product requirements.

14. **BUG-14 | `src/views/Dashboard/CityZones.js:823-832, 1848-1877, 5004-5011` — Tab 4 shows all technicians instead of approved coverage only (ODT)**
    - **Repro:** Open `/#/owner/city-zones` -> `4. Technician District Permissions`.
    - **Evidence:** `phase3_crud_and_extras.mjs` observed `rows: 3` (all technicians in DB), and `CityZones.js:823-832` loads Redux `fetchTechniciansShared` without filtering to approved coverage; line `5004-5011` also renders `"All 38 TN Districts"` button for non-owners even though `1815` gates `all_tn` to `isOwner`.
    - **Proposed Fix:** Add an approved-coverage filter/default in Tab 4 and hide `"All 38 TN Districts"` for non-owners.

15. **BUG-15 | `src/views/Dashboard/CancellationManagement.js:90-197` & No Standalone Penalty Management Page (ODT)**
    - **Repro:** Check `/#/owner/cancellation-management` for technician cancellation rules, and search sidebar routes for Penalty Management.
    - **Evidence:** `phase3_functional.mjs`: `hasInstantTab: true, hasScheduledTab: true, hasTechnicianRulesSection: false`. Penalty UI is fragmented across `TechnicianDetailsDrawer` (`PenaltiesTab`), `ComplaintManagement`, and `TechnicianPayouts` (`Penalty & Policy`).
    - **Proposed Fix:** Expose technician cancellation rules (instant/scheduled) in `CancellationManagement` (with backend support) and add a dedicated or linked Penalty Management view if required.

16. **BUG-16 | Backend Auth (`POST /api/user/login/owner`) — Permissive rate limit (`100 / 15m`) & user enumeration**
    - **Repro:** Send rapid invalid logins with non-existent phone vs valid phone + wrong password.
    - **Evidence:** `phase2_auth_api_test.mjs`: `ratelimit-limit: 100;w=900`; non-existent phone returns `404 USER_NOT_FOUND` while valid phone + wrong password returns `401 INVALID_CREDENTIALS`.
    - **Proposed Fix:** Tighten auth login rate limits (e.g. 5–10 attempts / 15 min) and return a uniform `401 Invalid credentials` message.

17. **BUG-17 | `src/views/Dashboard/UserManagement.js` & `ComplaintManagement.js` — Weak empty / 500 error feedback**
    - **Repro:** Mock `GET /user/users/user` returning `[]` and `GET /admin/complaints` returning `500`.
    - **Evidence:** `phase4_negative_edge.mjs`: `customersShowsEmpty: false`, `hasErrorFeedback: false` (no persistent inline `ErrorState` on `500` in `Complaints`; no explicit empty-state message in `Customers`).
    - **Proposed Fix:** Render `<EmptyState>` when customer list is `[]` and an inline `<ErrorState onRetry={...} />` when `listComplaints` fails with `500`.

### Low

18. **BUG-18 | `src/components/Sidebar/Sidebar.js:438-470` — Permanent vertical scrollbar gutter in left navigation (ODT: Customers/Sidebar scroll)**
    - **Repro:** View left sidebar at `1440x900`.
    - **Evidence:** `qa/screenshots/today_1440.png` + `Sidebar.js:445-455`: `overflowY="auto"` with `scrollbarGutter: "stable"` and a `7px` styled track renders a visible vertical scrollbar alongside the nav items; additionally `Today` Needs Attention card footnotes truncate (`Unassigned dispatc...`, `Expired or no-sho...`) and `Revenue & Bookings` legend items touch (`Product revenue● Bookings`).
    - **Proposed Fix:** Remove `scrollbarGutter: "stable"` / hide scrollbar unless overflowing cleanly, and give `Revenue & Bookings` legend items `gap={4}` + remove `noOfLines={1}` truncation on KPI subtitles.

19. **BUG-19 | `src/views/Dashboard/AdminManagement.js:2226` & `ProductManagement/CategoryProductEditor.js:242` — Duplicate JSX prop & missing required/regex indicator**
    - **Repro:** ESLint output on `npm run dev` + create product category with underscores/digits (`QA_Test_Cat_123`).
    - **Evidence:** ESLint warns `react/jsx-no-duplicate-props` at `AdminManagement.js:2226`; `POST /api/user/category` rejects underscores/digits with `400 Invalid category name` while `CategoryProductEditor.js` neither marks image as required in the label nor hints allowed name characters.
    - **Proposed Fix:** Remove duplicate JSX prop in `AdminManagement.js:2226`, add `isRequired` / helper text for category name rules & required image.

20. **BUG-20 | `.npmrc` — Invalid config keys (`auto-install-peers`, typo `stric-peer-dependecies`)**
    - **Repro:** Run any `npm` command (`npm test`, `npm run build`).
    - **Evidence:** Phase 1 CLI output: `npm warn Unknown project config "auto-install-peers"` and `npm warn Unknown project config "stric-peer-dependecies"`.
    - **Proposed Fix:** Clean up `.npmrc` keys for npm 11 compatibility.

---

## 6. Untested / Blocked Items & What Is Needed

1. **Non-Owner Admin RBAC, District Scoping & IDOR (`BLOCKED`)**:
   - *Needed:* A seeded **restricted Admin** account (scoped to 1 district and limited modules) and a **Customer** account credential/token to verify `403` enforcement across all 57 admin APIs, district isolation, and `/access-denied` UI guards.
2. **Backend Repo Route Inventory & Direct DB Inspection (`BLOCKED`)**:
   - *Needed:* Add `RighttouchServerNew` repository to the workspace and local MongoDB test instance so every backend route not referenced by the frontend can be inventoried and DB state verified directly.
3. **Live Payment, Payout, Email, SMS & Push Workflows (`NOT TESTED`)**:
   - *Needed:* Dedicated sandbox/mocked Razorpay + FCM + SMS/Email gateways on staging to safely verify `approveWithdrawal`, `markWithdrawalPaid`, `executeRefund`, and technician delivery notifications end-to-end.
