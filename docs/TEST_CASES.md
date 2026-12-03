# Test Cases & Quality Assurance Ledger
## CanteenConnect — Campus Canteen Pre-Order Management System

---

### 1. Test Suite Overview
- **Testing Layers Executed:**
  1. **Unit Testing:** `cd server && npm test` (`server/tests/unit.test.js`) — **10/10 Passed**
  2. **API, Security & End-to-End Integration Testing:** `node test-e2e.js` against seeded local MongoDB (`campus_canteen_e2e_test`) and live `server.js` (`PORT=5055`) — **All assertions Passed (exit code 0)**
  3. **Frontend Production Compilation Check:** `cd client && npm run build` (`vite build`) — **1,685 modules transformed, built cleanly in 4.50s (exit code 0)**
- **Environment:** Node.js v23.6.1, MongoDB v8.2.3 (local `127.0.0.1:27017`), Vite v5.4.21, Windows

> **Note on Test Scope & Environment:**
> - `server/.env` contains a MongoDB Atlas SRV URI whose hostname did not resolve via DNS in this offline/sandboxed environment (`querySrv ENOTFOUND`), and port `5000` was already occupied (`EADDRINUSE`). E2E API tests were therefore executed against a freshly seeded local MongoDB database (`campus_canteen_e2e_test`) with a dedicated `node server.js` instance on `PORT=5055`.
> - Interactive frontend UI flows (clicking buttons in a live browser DOM) were verified at compile/bundle time via `vite build`, not via an automated headless browser runner (e.g. Playwright/Cypress). Those UI-only interactions are explicitly marked `NOT RUN (UI Browser)` below rather than falsely marked `PASS`.

---

### 2. Backend Unit Test Results (`server/tests/unit.test.js`)

| Test ID | Feature Under Test | Input / Preconditions | Expected Result | Actual Result | Status | Evidence |
|---|---|---|---|---|---|---|
| **UT-01** | Email Format Validation | `student@college.edu`, `user.name+tag@campus.info`, `invalid-email`, `user@domain`, `{ $ne: '' }` | Valid emails return `true`; malformed strings and objects return `false` | Returned expected booleans for all 5 cases | **PASS** | `npm test` (`unit.test.js`) |
| **UT-02** | Password Complexity Validation | `Student@123`, `pass12`, `123456`, `abcdef`, `a1`, `null` | Requires 6–100 chars with >=1 letter & >=1 digit | Accepted valid passwords; rejected digits-only, letters-only, short, and `null` | **PASS** | `npm test` (`unit.test.js`) |
| **UT-03** | Image URL Validation | `https://...`, `http://localhost:5000/img.png`, `javascript:alert(1)`, `ftp://...`, `'not a url'` | Only `http://` and `https://` return `true` | Rejected `javascript:`, `ftp:`, and plain text | **PASS** | `npm test` (`unit.test.js`) |
| **UT-04** | Positive Price / Number Guard | `1`, `29.5`, `'45'`, `0`, `-5`, `true`, `''`, `NaN` | `> 0` finite numbers return `true`; `0`, negatives, booleans, empty, `NaN` return `false` | Matched expected values across all 8 inputs | **PASS** | `npm test` (`unit.test.js`) |
| **UT-05** | Positive Integer Quantity Guard | `1`, `50`, `'3'`, `1.5`, `0`, `-1`, `true` | Positive integers return `true`; decimals, `0`, negatives, booleans return `false` | Matched expected values across all 7 inputs | **PASS** | `npm test` (`unit.test.js`) |
| **UT-06** | ObjectId & String Helpers | Valid 24-hex ObjectId, `'not-an-id'`, `'Samosa'`, `'   '`, `123` | Validates Mongo ObjectIds and non-empty strings | Returned expected booleans | **PASS** | `npm test` (`unit.test.js`) |
| **UT-07** | Order Status State Machine | Transitions across `Placed`, `Accepted`, `Preparing`, `Ready for Pickup`, `Completed`, `Cancelled`, `Rejected` | Allows sequential workflow + pre-prep cancel/reject; blocks skipping, backward moves, and terminal edits | All valid transitions returned `true`; skipped/backward/terminal returned `false` | **PASS** | `npm test` (`unit.test.js`) |
| **UT-08** | Pickup Slots & Operating Hours | Reference Wed 10:10 AM; test past slot, 1:30 PM, 8:00 PM, Sat 4:00 PM, Sat 2:30 PM, Sunday | Enforces 15-min lead, Mon–Fri 8AM–6PM, Sat 8:30AM–3PM, Sun closed | Earliest Wed slot `10:30 AM`; accepted valid slots; rejected past/after-hours/Sunday | **PASS** | `npm test` (`unit.test.js`) |
| **UT-09** | Order ID Generator | Call `generateOrderId()` | Matches `^ORD-\d{8}-\d{4}$` | Produced valid `ORD-YYYYMMDD-XXXX` string | **PASS** | `npm test` (`unit.test.js`) |
| **UT-10** | Env Secret & CORS Allowlist Helpers | Empty/trimmed `JWT_SECRET`; comma-separated `CORS_ORIGINS` + `CLIENT_URL` | Throws on empty `JWT_SECRET`; trims secret; merges allowlisted origins | Threw expected error and returned exact origin array | **PASS** | `npm test` (`unit.test.js`) |

---

### 3. API, Integration, Security & End-to-End Test Results (`test-e2e.js`)

| Test ID | Module / Feature | Input / Preconditions | Expected Result | Actual Result | Status | Evidence |
|---|---|---|---|---|---|---|
| **TC-01** | CORS Allowlist Enforcement | `GET /api/health` with `Origin: http://localhost:5173` vs `https://malicious.example.com` | Allowed origin gets `200` + explicit header; disallowed gets `403` with no CORS header | `200` for `localhost:5173`; `403` for `malicious.example.com` | **PASS** | `test-e2e.js` |
| **TC-02** | Protected Route Auth Guard | Unauthenticated & malformed JWT calls to `/api/orders/my-orders` and `/api/admin/dashboard` | Server rejects with HTTP `401` | All 3 calls returned HTTP `401` | **PASS** | `test-e2e.js` |
| **TC-03** | Student Registration & Validation | Valid payload (`test_*@college.edu` + `role: 'admin'` tamper), invalid email, weak password | Valid returns `201` with `role: 'student'` & no `password`; invalid inputs return `400` | `201` forced `role: 'student'`; `password` omitted; invalid returned `400` | **PASS** | `test-e2e.js` |
| **TC-04** | Login & NoSQL Operator Rejection | Seeded student/admin logins; `{ email: { $ne: '' }, password: { $ne: '' } }` | Valid logins return `200` + JWT (no `password`); operator object returns `400` | Student & admin logged in cleanly; NoSQL payload returned `400` | **PASS** | `test-e2e.js` |
| **TC-05** | Admin Authorization (RBAC) | Student JWT calling `GET /api/admin/dashboard`, `POST /api/food`, `PUT /api/admin/orders/:id/status`, `PUT /api/admin/orders/:id/payment` | All rejected with HTTP `403 Forbidden` | All 4 admin operations returned HTTP `403` | **PASS** | `test-e2e.js` |
| **TC-06** | Cross-Student Order Authorization (IDOR) | Second student JWT calling `GET /api/orders/:id` and `PUT /api/orders/:id/cancel` on Student 1's order | Rejected with HTTP `403` | Both view and cancel attempts returned HTTP `403` | **PASS** | `test-e2e.js` |
| **TC-07** | Menu Display & Search/Filter | `GET /api/food?search=Burger`, `GET /api/food`, `?available=true`, `?available=false` | Returns seeded items matching search and availability filters | Matched Burger, full list (`>=10`), and availability subsets | **PASS** | `test-e2e.js` |
| **TC-08** | Food Validation & Management CRUD | Admin creates invalid items (empty name, price `0`, negative price, `javascript:` image) & valid dish, edits price to `0`, deletes dish | Invalid food data returns `400`; valid create (`201`) & delete (`200`) succeed | All invalid inputs rejected with `400`; valid create & delete passed | **PASS** | `test-e2e.js` |
| **TC-09** | Food Availability Lifecycle | Order Available dish (`201`) → Admin sets `available: false` → Order rejected (`400`) → Admin restores `available: true` → Order succeeds (`201`) | Menu filters & order endpoint enforce live availability | Sold-out item excluded from `available=true` and rejected on order with `400` | **PASS** | `test-e2e.js` |
| **TC-10** | Order Validation & Price Tampering Guard | Empty `items: []`, qty `1.5`, qty `0`, bad `foodItemId`; valid order with tampered `price: 1`, `totalAmount: 3`, `orderStatus: 'Completed'`, `paymentStatus: 'Paid'`, `userId: adminId` | Invalid payloads return `400`; valid order calculates total from DB prices, assigns JWT `userId`, sets `Placed` & `Pending` | All invalid orders returned `400`; valid order computed DB total & ignored tampered fields | **PASS** | `test-e2e.js` |
| **TC-11** | Immediate Order Defaults | `POST /api/orders` without `pickupType` | `pickupType: 'Immediate'`, `pickupTimeLabel: 'Immediate Preparation'` | Returned expected defaults | **PASS** | `test-e2e.js` |
| **TC-12** | Scheduled Pickup Slots & Validation | `GET /api/orders/pickup-slots`; submit missing slot, `pickupType: 'Express'`, past slot, 10 PM slot, `:17` slot, Sunday slot; valid slot from API | Invalid slots return `400`; valid slot returns `201` and persists in student history & admin orders | All 6 invalid cases returned `400`; valid scheduled order saved & visible to both roles | **PASS** | `test-e2e.js` |
| **TC-13** | Order Status Transitions & Stage Skipping | Test skipping (`Placed -> Preparing`, `Placed -> Completed`, `Accepted -> Ready`), backward (`Accepted -> Placed`), redundant (`Placed -> Placed`), unknown status, valid progression `Placed -> Accepted -> Preparing -> Ready for Pickup -> Completed`, and terminal edits | Invalid transitions return `400`; valid sequence succeeds and updates `statusHistory`; student sees updates | All invalid/terminal transitions rejected with `400`; full sequence succeeded | **PASS** | `test-e2e.js` |
| **TC-14** | Order Cancellation & Rejection Rules | Student cancels `Placed` order with reason (`200`); attempts cancel on `Accepted`/`Preparing` (`400`); Admin rejects `Placed` order with reason (`200`) | Pre-prep cancel/reject preserve student cooking `notes` in `notes` and store reason in `statusReason`; post-accept cancel blocked (`400`) | Verified `notes` preserved, `statusReason` recorded, and post-accept cancels rejected | **PASS** | `test-e2e.js` |
| **TC-15** | Separate Cash Payment Workflow | Mark order `Completed` (must stay `Pending`) → reject early/invalid/empty/cancelled/rejected payment updates (`400`) → confirm `Paid` (`200`, sets `paidAt`) → reject duplicate `Paid` & revert to `Pending` (`400`) → test `Paid` at `Ready for Pickup` & `?paymentStatus=Paid` filter | `Completed` keeps `paymentStatus: 'Pending'`; only admin `PUT /api/admin/orders/:id/payment` marks `Paid`; duplicates/invalid rejected | All assertions passed (`Completed` stayed `Pending`; separate confirmation set `Paid` + `paidAt`) | **PASS** | `test-e2e.js` |
| **TC-16** | Admin Analytics Calculations | Cross-check `GET /api/admin/dashboard?range=all`, `today`, `custom` (empty `2020-01-01..2020-01-03`), invalid `range`, inverted dates against `GET /api/admin/orders` | Matches exact DB `totalOrders`, `completedOrders`, `activeOrders`, Paid-only `confirmedRevenue`, `statusDistribution`, `dailyStats`, `topFoodItems`; rejects invalid filters (`400`) | All counts, Paid-only revenue, distribution sums, sorting, and empty range matched DB | **PASS** | `test-e2e.js` |

---

### 4. Frontend Build & Manual Browser Verification Status

| Check ID | Scope | Verification Method | Result | Status |
|---|---|---|---|---|
| **FE-01** | Full React + Vite Production Bundle (Cart, Checkout Scheduled Pickup, Availability Polling, Student Tracking/History, Admin Dashboard/Analytics/Orders/Menu) | `cd client && npm run build` | `1,685` modules transformed, `dist/` built in `4.50s`, exit code `0` | **PASS** |
| **FE-02** | Tailwind v3 Utility Compatibility Audit | Recursive grep across `client/src` | Fixed `bg-linear-to-r` in `AdminProfile.jsx` (which caused invisible white text on white background in Tailwind v3) and replaced `shadow-xs` / `backdrop-blur-xs` across 9 files | **PASS** |
| **FE-03** | Live Interactive DOM/Browser E2E Click-Through | Headless or manual browser session | Not executed in a live browser runner during this pass | **NOT RUN (UI Browser)** |

---

### 5. Unresolved Issues & Limitations

1. **Atlas DNS in Offline/Sandboxed Environment (`server/.env`):** Your local `server/.env` references a MongoDB Atlas SRV cluster that could not be resolved in this environment (`querySrv ENOTFOUND`), and port `5000` was already in use. When running locally, ensure internet/DNS access for Atlas or point `MONGO_URI` to local MongoDB (`mongodb://127.0.0.1:27017/campus_canteen`).
2. **Client `localStorage` JWT & No Auth Rate Limiting:** JWTs remain stored in `localStorage` to keep the existing auth architecture simple, and no external rate-limiting library (`express-rate-limit`) was added.
3. **Interactive Browser Testing Pending:** Automated Playwright/Cypress browser tests were not added or executed; all UI logic was verified via `vite build` compilation and API integration tests.
