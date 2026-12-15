# PLAN: RightTouch admin dashboard: care UI (changes 1–7)

Stack: React 17 / CRA 5 / Chakra UI v1 / Redux Toolkit (dashboard); Node/Express + Mongoose 9 (server)
Goal: make customer care, technician care and "what needs attention" fast and clear for admin staff.
Out of scope: Flutter apps; customer notes/contact log; PDF export; changing URL paths; sidebar visual style; git push (any branch), merging, deploying.

## Hard constraints
- No scope creep. Touch only files listed per phase (log any extra file under STATUS "Plan changes" with the reason).
- No placeholders, no "rest unchanged", no stubs, no fake data.
- No fabricated output. Gate evidence = real command output or file:line citations.
- One commit per phase: `phase-N: <title>`. No Co-Authored-By. Never commit public/env-config.js.
- Update docs/STATUS.md after every phase before moving on.
- Server queries keep the admin district scope (resolveScopedDistrictIds).

## Standard gates
DASH-GATE (dashboard repo):
  1. npx eslint <every file changed in the phase>      -> 0 errors (warnings allowed, but no NEW warnings in changed lines)
  2. npx cross-env CI=false react-scripts build         -> ends with "Compiled successfully" or "Compiled with warnings"; never "Failed to compile"
  3. git checkout -- public/env-config.js
SERVER-GATE (server repo):
  1. node --check <every changed .js file>             -> no output
  2. node -e "import('./<each changed file>').then(()=>console.log('ok'))"  -> prints ok for each
  3. npm test                                          -> 0 failures

## Phase 1: Menu regroup, renames, missing pages (UI only)
- Inputs: src/components/Sidebar/Sidebar.js, src/routes.js, src/components/common/CommandPalette.js
- Output:
  - Sidebar.js SIDEBAR_GROUPS becomes:
    Today:            Dashboard (label "Today", path /owner/dashboard)
    Customer Care:    Customers (/owner/user-management), Complaints (/owner/complaints, badge customerReports), Cancellations & Refunds (/owner/cancellation-management), Ratings & Reviews (/owner/reports-ratings)
    Technician Care:  Technicians (/owner/admin-management, badge technicianApplications), Skill Requests (/owner/skill-requests), Bank Change Requests (/owner/bank-change-requests), Pay to Technician (/owner/technician-payouts)
    Operations:       Scheduling & Dispatch (/owner/scheduling-ops), City Zones (/owner/city-zones)
    Catalog:          Product Management (badge productQuoteRequests), Service Management
    Finance:          Finance Tracking, Commission Management, Rewards
    Settings & Access: Admin Permissions, Credentials
  - routes.js `name` values match the new labels (paths unchanged).
  - CommandPalette labels match.
- Gate: DASH-GATE; plus `CI=true npx react-scripts test --watchAll=false src/config` -> all pass; plus citation of Sidebar.js lines showing the 7 groups.

## Phase 2: Record links + open-by-URL (customers, technicians)
- Inputs: phase 1
- Output:
  - NEW src/utils/recordLinks.js: customerUrl(id), technicianUrl(id), complaintUrl(id), bookingUrl(id) -> "/owner/user-management?customer=<id>", "/owner/admin-management?technician=<id>", "/owner/complaints?complaint=<id>", "/owner/scheduling-ops?booking=<id>".
  - NEW src/components/common/RecordLink.js: <RecordLink type="customer|technician|complaint|booking" id label /> renders the label as a router link (falls back to plain text when id missing or canAccessPath is false). Export from components/common/index.js.
  - src/views/Dashboard/UserManagement.js: on load and when ?customer= changes, open CustomerDetailsDrawer for that id (fetch the customer if not in the loaded list); closing the drawer removes the param.
  - src/views/Dashboard/AdminManagement.js: same for ?technician= with TechnicianDetailsDrawer.
  - CommandPalette.js: choosing a customer or technician navigates to its record URL (opens the drawer), not a filtered list.
- Gate: DASH-GATE; citations for the query-param effect in both pages.

## Phase 3: Open-by-URL for complaints and bookings; names instead of raw IDs
- Inputs: phase 2
- Output:
  - ComplaintManagement.js: ?complaint=<id> opens that complaint's detail; closing removes the param.
  - SchedulingOps.js: ?booking=<id> opens that booking's detail.
  - Replace raw customer / technician / booking ID text with <RecordLink> (show the name; short #ID only as secondary text) in: ComplaintManagement.js list rows + detail, CancellationManagement.js rows + detail, FinanceTracking.js breakdown rows, TechnicianPayouts.js rows, CustomerDetailsDrawer.js bookings list, TechnicianDetailsDrawer.js where a customer or booking is shown.
- Gate: DASH-GATE; `grep -n "RecordLink" <each file above>` shows at least one use per file.

## Phase S1 (server): per-person and date filters
- Repo: server, branch feat/care-ui-api
- Inputs: Controllers/complaintController.js, Services/complaintService.js, Controllers/cancellationController.js, Controllers/refundController.js, Controllers/serviceBookController.js (getOwnerAllBookings)
- Output (all optional query params, ObjectId-validated, invalid -> 400 like neighbours, district scope kept):
  - GET /api/admin/complaints: customerId, technicianId, assignedAdminId=unassigned (null/missing assignee), from, to (createdAt)
  - GET /api/admin/cancellations: customerId, technicianId
  - GET /api/admin/refunds: customerId
  - GET /api/user/booking/getAllBookings: customerId, technicianId
  - NEW test/careFilters.test.js unit-testing any pure helper you add (e.g. a shared parseObjectIdParam). (Note: test/ is in .gitignore; keep the test local; say so in STATUS.)
- Gate: SERVER-GATE; citations of each new filter clause.

## Phase S2 (server): attention and health counts
- Repo: server
- Inputs: Schemas (Report, ServiceBooking, TechnicianProfile/TechnicianKyc, WithdrawalRequest, Refund, TechnicianSkillRequest), Routes for /api/admin
- Output:
  - NEW Controllers/adminOverviewController.js + route GET /api/admin/overview (Auth, Admin|Owner, district-scoped) returning:
    attention: { openComplaints, overdueComplaints, unassignedComplaints, bookingsWaitingForTechnician, failedOrNoShowToday, pendingKyc, pendingWithdrawals, refundsToApprove, pendingSkillRequests, pendingBankChanges, cancellationsNeedingAction }
    health (for ?range=today|7d|30d, default today): { bookings, completed, completionRate, cancelled, cancellationRate, averageRating, revenuePaise }
  - Each count uses the SAME definition the list page uses (e.g. pendingWithdrawals = what Pay to Technician shows as pending; cancellationsNeedingAction = cancellations needsAction=true). Cite the list query you matched in a code comment.
  - All counts run with countDocuments / aggregate, in parallel.
- Gate: SERVER-GATE; citation of the route registration and of each count's filter.

## Phase 4: Customer 360 drawer
- Inputs: phase 3, phase S1
- Output:
  - CustomerDetailsDrawer.js tabs: Overview, Bookings, Complaints & refunds, Cancellations, Rewards, Ratings. Put each new tab in its own file under NEW src/components/UserManagement/customer360/ (OverviewTab.js, ComplaintsRefundsTab.js, CancellationsTab.js, RewardsTab.js, RatingsTab.js) — don't grow the drawer file.
  - Overview: contact with Call (tel:), WhatsApp (https://wa.me/91<digits>), Copy; status + blocked reason; lifetime value (sum of paid bookings); last booking date; open issues count (open complaints + cancellations needing action) — each number links to its tab.
  - Bookings: rows clickable -> bookingUrl.
  - Complaints & refunds: /admin/complaints?customerId= and /admin/refunds?customerId=, with status badge and age.
  - Cancellations: /admin/cancellations?customerId=, with fee and refund status.
  - Rewards: /admin/rewards/wallets/:customerId balance + history.
  - Ratings: /user/getAllRatings?userId=.
  - Each tab loads only when first opened; has loading, empty and error states (EmptyState / LoadingState).
  - Rename the page title "User Management" -> "Customers" in UserManagement.js.
- Gate: DASH-GATE; citations of the endpoint call in each tab file.

## Phase 5: Technician 360 drawer
- Inputs: phase 3, phase S1
- Output:
  - Add tabs to TechnicianDetailsDrawer.js (keep Skills, KYC, Bank): Jobs, Reviews, Complaints, Penalties, Wallet & payouts, Requests. Each tab is a NEW file under src/components/AdminManagement/technician360/; the drawer only imports and mounts them.
  - Jobs: getAllBookings?technicianId= (rows -> bookingUrl). Reviews: getAllRatings?technicianId= (individual reviews + average + count by stars). Complaints: /admin/complaints?technicianId=. Penalties: /admin/wallet/technician/:id/penalties. Wallet & payouts: /admin/wallet/withdrawals?technicianId= plus a "View all payouts" link to /owner/technician-payouts with that technician pre-selected (add ?technician= support to TechnicianPayouts.js).
  - Requests: pending skill requests (/admin/technician-skill-requests?technicianId=&status=pending) and pending bank change, with Approve/Reject using the existing review API calls and the same confirm + permission checks as SkillRequests.js / BankChangeRequests.js.
  - Lazy load per tab; loading/empty/error states.
- Gate: DASH-GATE; citations of each endpoint call; citation that review buttons are wrapped in the same hasActionPermission check as the source pages.

## Phase 6: Technician Care inbox
- Inputs: phase 5, phase S2
- Output:
  - NEW src/views/Dashboard/TechnicianCare.js, route /owner/technician-care (add to routes.js, accessPolicy.js paths for the technicians screen, Sidebar "Technician Care" group as first item "Care Inbox").
  - Tabs with counts from GET /api/admin/overview attention: New applications / KYC, Skill requests, Bank changes, Withdrawals, Suspended / under review.
  - Skill requests and Bank changes tabs render the existing SkillRequests and BankChangeRequests page components (refactor them to accept an `embedded` prop that hides their page header) — don't copy their code.
  - Applications/KYC, Withdrawals, Suspended tabs: compact lists (DataTable) with row -> technicianUrl, and a "Open full list" link to the existing page with the matching filter.
  - Live refresh with useAdminLiveSync on technician, technician_request and finance events.
- Gate: DASH-GATE; `CI=true npx react-scripts test --watchAll=false src/config` passes (add a test that /technician-care follows the technicians screen permission).

## Phase 7: Complaints screen
- Inputs: phase 3, phase S1
- Output (ComplaintManagement.js; move new pieces into NEW files under src/components/refunds/ or src/components/complaints/ to stop the file growing):
  - Columns: Age (colour by the 24 h / 48 h constant), Priority (server severity badge), Assignee (name or "Unassigned").
  - Filters: "My complaints" (assignedAdminId = signed-in admin id), "Unassigned" (assignedAdminId=unassigned), date range (from/to), City (districtId, from the districts list the page already loads or listDistricts). Category and Overdue already exist — keep them.
  - Tab labels: "Technicians" -> "Technician at fault", "Customers" -> "Customer at fault".
  - Customer, technician, booking in rows and detail use RecordLink (if not already done in phase 3).
- Gate: DASH-GATE; citations of the new params in the listComplaints call.

## Phase 8: "Today" home page
- Inputs: phase S2
- Output:
  - Dashboard.js: page title "Today".
    Row 1 "Needs attention" — clickable KpiCards: Open complaints (overdue count in red), Bookings waiting for a technician, Failed / no-show today, Pending KYC, Pending withdrawals, Refunds to approve. Each navigates to the page with the matching filter (add the query-param filter support on the target page if missing, and list those files under Plan changes).
    Row 2 "Health" — Bookings, Completion rate, Average rating, Cancellation rate, Revenue, using the existing Today/7D/30D range tabs mapped to ?range=.
    Below: keep the existing trend charts and service/product performance. Remove the catalog-count cards.
  - NEW src/api/overview.js (getAdminOverview) and NEW src/hooks/useAdminOverview.js (load + live refresh on booking, complaint, finance, technician, technician_request events, debounce 1500 ms).
  - Cards hidden when canAccessPath is false for their target.
- Gate: DASH-GATE; citation of the overview call and of each card's navigate target.

## Phase 9: Menu badges for every queue
- Inputs: phase 8
- Output: Sidebar badges, from useAdminOverview (keep the existing 3 unread-count badges working): Complaints (openComplaints), Cancellations & Refunds (cancellationsNeedingAction), Technicians (pendingKyc), Skill Requests (pendingSkillRequests), Bank Change Requests (pendingBankChanges), Pay to Technician (pendingWithdrawals), Care Inbox (sum of its tabs). Files: Sidebar.js, SidebarItem.js (if a second badge style is needed), useAdminOverview.js.
- Gate: DASH-GATE; citation of each badge mapping.

## Phase S3 (server): trend aggregates
- Repo: server
- Output: NEW GET /api/admin/insights?range=7d|30d|90d (district-scoped, Admin|Owner) returning: newCustomers, returningCustomers, repeatRate, topComplaintCategories[{category,count}], ratingDistribution{1..5}, techniciansMostComplaints[{technicianId,name,count}] (top 10), techniciansMostCancellations[...] (top 10), byDistrict[{districtId,name,bookings,complaints,cancellations}]. Aggregations only; indexes already on createdAt/status — if a pipeline needs a new index, list it in STATUS Blockers instead of adding it.
- Gate: SERVER-GATE; citations of each aggregation.

## Phase 10: Trends view
- Inputs: phase S3
- Output: NEW src/views/Dashboard/Insights.js (route /owner/insights, Finance group "Insights", same permission as dashboard), NEW src/api/insights.js. Charts use the chart components already in src/components/Charts. Range tabs 7D/30D/90D. Technician names use RecordLink. Loading/empty/error states.
- Gate: DASH-GATE; config tests pass with /insights added to accessPolicy.

## Phase 11: CSV export
- Output: NEW src/utils/exportCsv.js (rows + columns -> CSV with UTF-8 BOM, quotes escaped, phone numbers kept as text, dates as dd-mm-yyyy hh:mm) + NEW test src/utils/exportCsv.test.js. "Export CSV" button on: Customers, Technicians, Complaints, Cancellations, Finance breakdown, Pay to Technician. Export = current filters, all pages fetched from the server (cap 10,000 rows; warn when capped). Respect MaskedPhone rules: export the same masked value the list shows unless the user has the permission to see full numbers.
- Gate: DASH-GATE; `CI=true npx react-scripts test --watchAll=false src/utils/exportCsv.test.js` passes.

## Phase 12: Consistency pass
- Output: every page reachable from the sidebar uses PageHeader with a title that matches its menu label (Title Case), and shows EmptyState / LoadingState / error alert for its main list. Lists touched in phases 4–11 use DataTable. Do NOT rewrite untouched tables in this phase — list them in STATUS as follow-ups.
- Gate: DASH-GATE; a table in STATUS: page | header title | uses PageHeader (file:line).
