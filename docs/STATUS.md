# STATUS

Updated: 2026-12-16T04:07:33Z
Agent: Claude (takeover)
Current phase: 12

| Phase | Title | Repo | State | Commit | Gate evidence |
|---|---|---|---|---|---|
| 1 | Menu regroup, renames, missing pages | dashboard | DONE | 9b7aed7 | eslint 0 errors; `src/config` 2 suites / 20 tests pass; `react-scripts build` "Compiled with warnings."; `src/components/Sidebar/Sidebar.js:49-103` (`Today` L51, `Customer Care` L57, `Technician Care` L66, `Operations` L75, `Catalog` L82, `Finance` L89, `Settings & Access` L97) |
| 2 | Record links + open-by-URL (customers, technicians) | dashboard | DONE | 8377218 | eslint 0 errors; `react-scripts build` "Compiled with warnings."; `UserManagement.js:583-631` (`?customer=` effect & `handleCloseUserDrawer` L569-581); `AdminManagement.js:845-896` (`?technician=` effect & `handleCloseTechnicianDrawer` L831-843); `CommandPalette.js:321,368` |
| 3 | Open-by-URL complaints/bookings; names not IDs | dashboard | DONE | 3828a40 | eslint 0 errors; `react-scripts build` "Compiled with warnings."; `Select-String "RecordLink"` matches in `ComplaintManagement.js`, `CancellationManagement.js`, `FinanceTracking.js`, `TechnicianPayouts.js`, `TechnicianPayoutsTable.js`, `CustomerDetailsDrawer.js`, `TechnicianDetailsDrawer.js`; `?complaint=` in `ComplaintManagement.js`; `?booking=` in `SchedulingOps.js` |
| S1 | Per-person and date filters | server | DONE | 760d93b | `node --check` 0 errors; all 6 changed files printed `ok` on dynamic import; `npm test` 10/10 pass (`test/careFilters.test.js` kept local, gitignored); complaints filters `Services/complaintService.js:751-766`; cancellations `Controllers/cancellationController.js:287-291`; refunds `Controllers/refundController.js:303,312`; bookings `Controllers/serviceBookController.js:4271-4281` |
| S2 | Attention and health counts | server | DONE | 1cd2e9d | `node --check` 0 errors; `adminOverviewController.js` & `adminOverviewRoutes.js` printed `ok`; `npm test` 11/11 pass (`test/adminOverview.test.js` kept local); route `Routes/adminOverviewRoutes.js:7` mounted at `index.js:806`; all 11 parallel attention counts & 2 health aggs in `Controllers/adminOverviewController.js:128-251` |
| 4 | Customer 360 drawer | dashboard | DONE | 2a960e5 | eslint 0 errors (0 warnings); `react-scripts build` "Compiled with warnings."; endpoints: `OverviewTab.js:74,77`, `ComplaintsRefundsTab.js:45-46`, `CancellationsTab.js:41`, `RewardsTab.js:37`, `RatingsTab.js:27`; title `"Customers"` in `UserManagement.js:704` |
| 5 | Technician 360 drawer | dashboard | DONE | 593e8c3 | eslint 0 errors; `react-scripts build` "Compiled with warnings."; endpoints: `JobsTab.js:30`, `ReviewsTab.js:29`, `ComplaintsTab.js:36`, `PenaltiesTab.js:33`, `WalletPayoutsTab.js:42`, `RequestsTab.js:71,73`; permissions: `RequestsTab.js:39-45,231,275` (`hasActionPermission("technicians","manage_skills")` & `isOwnerRole`) |
| 6 | Technician Care inbox | dashboard | DONE | 1d56a3b | eslint 0 errors; `src/config` 2 suites / 20 tests pass (`/technician-care` test in `accessPolicy.test.js:81-94`); `react-scripts build` "Compiled with warnings."; `TechnicianCare.js` embeds `SkillRequests` & `BankChangeRequests`, uses `DataTable` + `useAdminLiveSync` |
| 7 | Complaints screen | dashboard | DONE | 50f23ba | eslint 0 errors (`ComplaintMetaBadges.js`, `ComplaintFiltersBar.js` 0 warnings; `ComplaintManagement.js` 0 new warnings); `react-scripts build` "Compiled with warnings."; `listComplaints` params (`assignedAdminId`, `from`, `to`, `districtId`, `overdue`, `category`, `status`, `search`) at `ComplaintManagement.js:327-347` |
| 8 | "Today" home page | dashboard | DONE | e190385 | eslint 0 errors (0 warnings in `useAdminOverview.js`, `Dashboard.js`, `SchedulingOps.js`); `react-scripts build` "Compiled with warnings."; overview call `Dashboard.js:129` (`useAdminOverview(timeframe)`); targets `Dashboard.js:421,432,443,454,465,476` |
| 9 | Menu badges for every queue | dashboard | DONE | 0bd19b3 | eslint 0 errors (0 warnings in `Sidebar.js`, `SidebarItem.js`); `react-scripts build` "Compiled with warnings."; badge mappings `Sidebar.js:63-124` (`customerReports`+`openComplaints`, `cancellationsNeedingAction`, `careInbox` summed L151-167, `technicianApplications`+`pendingKyc`, `pendingSkillRequests`, `pendingBankChanges`, `pendingWithdrawals`, `productQuoteRequests`) |
| S3 | Trend aggregates | server | DONE | c849b25 | `node --check` 0 errors; `adminOverviewController.js` & `adminOverviewRoutes.js` printed `ok`; `npm test` 12/12 pass (`test/adminOverview.test.js` kept local); route `Routes/adminOverviewRoutes.js:8` (`GET /api/admin/insights`); pipelines `Controllers/adminOverviewController.js:411-574` |
| 10 | Trends view | dashboard | DONE | ad7b41c | eslint 0 problems on the 6 changed files; `src/config` 2 suites / 20 tests pass (insights asserts in `accessPolicy.test.js`); `react-scripts build` "Compiled with warnings."; route `routes.js` `/insights` (moduleKey dashboard); `accessPolicy.js` dashboard paths include `/insights`; Sidebar Finance group "Insights"; `Insights.js` calls `getAdminInsights(range)` (`api/insights.js:3-4`) |
| 11 | CSV export | dashboard | DONE | (this commit) | eslint 0 errors and no new warnings on the 11 changed/new files (before/after diff of `eslint -f unix`); `react-scripts test src/utils/exportCsv.test.js src/config` 33/33 pass; `react-scripts build` "Compiled with warnings."; `utils/exportCsv.js` (BOM, csvCell formula guard, dd-mm-yyyy hh:mm, phones as text, `fetchAllPages` cap 10,000); `hooks/useCsvExport.js`; buttons: ComplaintManagement, CancellationManagement, FinanceTracking (Breakdown + Payments read all pages; Technicians tab = filtered list), TechnicianPayouts (all pages), UserManagement, AdminManagement |
| 12 | Consistency pass | dashboard | TODO | | |

States: TODO | IN_PROGRESS | DONE | REOPENED | UNVERIFIED | BLOCKED

## In progress
- Phase: 10
- Files touched:
- Exact stopping point:
- Next action:

## Blockers
- Phase S3 index advisory (non-blocking): `ServiceBooking`, `Report`, and `Rating` do not have standalone `{ createdAt: -1 }` indexes; add via DBA/schema review if range scan latency appears under high volume (existing compound indexes kept untouched per PLAN constraint).

## Plan changes
- Phase 3: Also edited `src/components/TechnicianPayouts/TechnicianPayoutsTable.js` because withdrawal rows are rendered by that component (used by `TechnicianPayouts.js`).
- Phase S1: Added pure helpers `parseObjectIdParam` and `parseDateBound` in `RighttouchServerNew/Utils/safeQuery.js` alongside existing ObjectId validation helpers (`test/careFilters.test.js` kept local per `.gitignore`).
- Phase 4: Added shared complaint age colour constant & helper in `src/utils/complaintAge.js` (<24h normal, 24–48h amber, >48h red) for reuse in Phase 7.
- Phase 6: Created `src/api/overview.js` (`getAdminOverview`) in Phase 6 so `TechnicianCare.js` can read `attention` counts (reused in Phases 8–9); added `?kyc=` / `?workStatus=` support to `AdminManagement.js` and `?status=` support to `TechnicianPayouts.js` for "Open full list" links.
- Phase 8: Added `?assignment=unassigned` and `?hasNoShow=true` URL query-param handling in `src/views/Dashboard/SchedulingOps.js` so Today attention cards open the matching filtered queue directly.

## Env / run notes
- webpack pinned locally with `npm install webpack@5.97.1 --no-save` (re-run after any fresh npm install).
- Server tests in test/ are gitignored: kept local only.
- Browser checks needing sign-in: UNVERIFIED (owner signs in and checks).
