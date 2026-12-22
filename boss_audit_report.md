# Boss-Ready Multi-Agent Audit & Approval Report — `crm.axiino.com`

**Date:** 2026-12-22
**Executive Verdict:** `[BOSS APPROVED]` (Plan Approved for Wave 1–4 Execution)
**Current Codebase Readiness Score:** **58 / 100** *(Not ready for production deploy until Wave 1–3 fixes are applied)*
**Build & Syntax Verification (Observed):**
- Backend JS syntax (`node -c` across `backend/routes/*.js`, `backend/utils/*.js`, `backend/middleware/*.js`): **PASS**
- Frontend Production Build (`cd frontend && npm run build` via Vite 6.4.3): **PASS** (449 modules, built in 23.20s)

---

## 1. Executive Summary ("Is Everything Correct Now?")

**No — do NOT deploy to production yet.** While many P0 foundations were recently added (JWT `HS256` pinning, `tenantScope.js`, `urlValidator.js`, Razorpay HMAC + `LOCK.UPDATE` verification, `inventory.js` locking, `Dashboard.jsx` `availableUsers` fix), our 4-agent adversarial audit (`Proposer Architect`, `Critical Challenger`, `UX & Commercial Strategist`, and `Boss Reviewer`) uncovered **1 critical runtime regression** (`AuthContext.jsx` infinite loading spinner for logged-in users) and several **P0/P1 security, billing, and UX gaps** that must be fixed in Waves 1–4.

---

## 2. Verified Plus Points (What Works Well Now)

1. **Fail-Closed Auth & JWT Pinning (`backend/middleware/auth.js:26-50`, `backend/routes/auth.js:48-127`)**:
   - `protect` pins `algorithms: ['HS256']`, verifies `user.isActive`, hashes OTPs/reset tokens via `hashToken`, enforces 8-char password complexity on `/reset-password` & `/profile`, and validates avatar URLs via `assertSafeAvatarUrl`.
2. **Fail-Closed Tenant Scoping (`backend/utils/tenantScope.js:26-177`)**:
   - `buildCompanyWhere` and `buildTenantScope` fail closed (`NULL_UUID` / `403`) for non-super-admins without an org or allowed company; `inventory.js` uses `SELECT ... FOR UPDATE` row locking.
3. **SSRF & Push Hardening (`backend/utils/urlValidator.js:75-160`, `backend/routes/notifications.js:68-75`)**:
   - `assertSafePushEndpoint` blocks RFC1918/loopback/metadata IPs and restricts push endpoints to `ALLOWED_PUSH_DOMAINS` (FCM, Mozilla, Apple); `/subscribe` enforces `organizationId` and `isActive`.
4. **Razorpay Verification & Production Error Stripping (`backend/routes/saasAdmin.js:261-370`, `backend/routes/publicSaas.js:343-495`, `backend/server.js:223-236, 304-315`)**:
   - Payment/webhook handlers use `crypto.timingSafeEqual` and `LOCK.UPDATE` transactions; `NODE_ENV === 'production'` strips raw `error` fields on `>= 500` responses; `/uploads` blocks unauthenticated direct access (except `/uploads/avatars` with `sandbox` CSP).
5. **Multi-Industry & SaaS Foundation (`backend/utils/industryPresets.js`, `frontend/src/pages/LandingPage.jsx`)**:
   - 13 industry presets with dynamic terminology, visual lead-field builder, and atomic self-serve trial provisioning (`POST /api/public/signup`).

---

## 3. Verified Minus Points (`P0 / P1 / P2` with `file:line` Citations)

### P0 — Critical Runtime, Security & Billing Blockers
| # | File:Line | Issue | Required Fix |
|---|-----------|-------|--------------|
| 1 | `frontend/src/context/AuthContext.jsx:155-204` | **Infinite Loading Spinner**: `setLoading(false)` is only in the `else` (`!token`) branch. Every logged-in user refreshing the page is stuck on the loading spinner forever. | Wrap `if (token) { ... }` in `try { ... } finally { setLoading(false); }`. |
| 2 | `backend/server.js:45-62` & `backend/middleware/auth.js:40` | **Socket.IO & `tokenVersion` Bypass**: Socket.IO `jwt.verify` lacks `algorithms: ['HS256']` and `tokenVersion` check; `auth.js:40` skips `tokenVersion` if missing from token. | Pin `HS256` and enforce fail-closed `Number(decoded.tokenVersion ?? -1) !== Number(req.user.tokenVersion ?? 0)` in both HTTP and Socket.IO. |
| 3 | `backend/routes/chat.js:76` vs `backend/server.js:68-84` | **Workspace Chat Dropped**: `emitChatMessage` emits to `chat_server_${chatServerId}`, but `server.js` never joins `chat_server_*` rooms on socket connect. | Resolve `Company.chatServerId` (and org `ChatServer`s for `org_admin`) server-side on connection and join `chat_server_${id}`. |
| 4 | `backend/routes/uam.js:186-190, 236-247, 301-384, 419` | **UAM Privilege Escalation & IDOR**: Only `company_admin` is blocked from `org_admin`; `dept_manager`/custom roles can assign `org_admin` or edit/delete higher ranks. `PUT /users/:id` lacks `departmentId`/`companyIds` org checks, `managerId` cycle/company checks, and `tokenVersion` bump. | Enforce strict numeric rank hierarchy (`super_admin:5 > org_admin:4 > company_admin:3 > dept_manager:2 > user:1`), validate `departmentId`/`companyIds`/`managerId` scope + cycles, enforce 8-char password on `POST`, and bump `tokenVersion` on role/company/active change. |
| 5 | `backend/routes/permissions.js:136-184` | **Cross-Company Role Tampering**: `company_admin` can modify org-wide `Role` permissions affecting other companies. | Restrict `PUT /api/permissions/role/:roleId` to `super_admin` / `org_admin` (or enforce rank + company-scoped role ownership). |
| 6 | `backend/routes/saasAdmin.js:714-715` vs `backend/utils/subscriptionGuard.js:66` | **Cancel-Autopay Immediate Lockout**: `cancel-autopay` sets `status: 'canceled'` without `cancelAtPeriodEnd: true`, locking out paying users immediately instead of honoring `currentPeriodEnd`. | Set `cancelAtPeriodEnd: true` (keeping `status: 'active'` until `currentPeriodEnd`), and cancel old `gatewaySubscriptionId` only inside `verify-subscription` after new payment succeeds. |
| 7 | `backend/routes/leads.js:816-825, 892-935, 1051-1120` | **Leads IDOR & Financial Overwrite**: `PUT /leads/:id` allows moving `companyId` to any org company without `allowedCompanyIds` check and lets non-finance roles overwrite `applyGst/applyTds/gstAmount/tdsAmount/totalValue`; `DELETE` & `bulk-delete` lack ownership/team scope. | Check `allowedCompanyIds` on `companyId` change; strip immutable financial fields for non-finance `PUT`; enforce ownership/`dept_manager` scope on `DELETE`/`bulk-delete`; gate UI controls in `LeadsPage.jsx`. |
| 8 | `backend/routes/staffSummary.js:560-571` | **Self-Salary Escalation**: Any `dept_head` or `staff-summary-dept:canEdit` user can edit their own `baseSalary` and leave quotas. | Block self-edits (`req.params.id === req.user.id` -> `403`) and gate salary/quota edits behind explicit UAM `canEdit` + `org_admin`/HR. |
| 9 | `backend/routes/esign.js:76-139` | **E-Sign TOCTOU Race, No Expiry & PII Leak**: Non-transactional `/public/:token/sign` allows concurrent double-signing; no `expiresAt`; `GET /public/:token` exposes `signedIp`, `signatureData`, and lead email/phone after signing. | Wrap sign in `sequelize.transaction` + `LOCK.UPDATE`; add 14-day `expiresAt` (backfill pending); mask `signedIp`/PII/signature once signed; add expired UI + Resend Link. |
| 10 | `frontend/src/pages/quotations/QuotationPage.jsx:1043-1088` vs `backend/routes/quotations.js:10-19` | **Missing `Qty` Input & Calculation Mismatch**: `QuotationPage.jsx` computes `qty * rate` without a `Qty` column input; `quotations.js` uses its own `computeTotals` ignoring `taxCalculator.js` and discounts. | Add `Qty` column and unify `taxCalculator.js` across frontend preview, `quotations.js`, and PDF export. |
| 11 | `frontend/src/pages/LandingPage.jsx:820-885` vs `backend/routes/publicSaas.js:25-145` | **Signup Security Mismatch**: `LandingPage.jsx` lacks Turnstile widget and OTP UI, breaking signup if `TURNSTILE_SECRET_KEY` or `REQUIRE_SIGNUP_OTP=true` is enabled. | Expose `GET /api/public/config` (`turnstileSiteKey`, `requireSignupOtp`) and render Turnstile + 2-step OTP UI in `LandingPage.jsx`. |

### P1 — High-Priority Data Integrity, Performance & UX Bugs
| # | File:Line | Issue | Required Fix |
|---|-----------|-------|--------------|
| 12 | `backend/server.js:376-465` | **Boot Seeder Over-Grants `dept_manager`**: Every server restart grants `dept_manager` full financial/payroll/billing permissions, overwriting UAM restrictions. | Remove `dept_manager` from boot auto-seeder; seed defaults only for newly created orgs/roles. |
| 13 | `backend/models/Attendance.js` & `backend/routes/attendance.js:171-208, 830-868, 1168` | **Attendance Unique Index, `extend-session` & `'earned'` Leave**: Missing `(userId, date)` unique index breaks `upsert`; `extend-session` allows unlimited `+12h` stacking; `'earned'` leave bypasses balance check. | Run pre-index deduplication migration before adding unique `(userId, date)` index; cap `extend-session` (1/day, <= 16h total shift); normalize `'earned'` -> `'paid'` inside a transaction. |
| 14 | `backend/routes/departments.js:441-466, 575` | **`baseSalary` Leak & Unscoped `reassign-lead`**: `hierarchy-details` returns `baseSalary` to non-HR viewers; `reassign-lead` lacks `allowedCompanyIds` & HOD/admin check. | Strip `baseSalary` from `hierarchy-details`; enforce `allowedCompanyIds` + HOD/admin check on `reassign-lead`. |
| 15 | `backend/routes/designs.js:499, 523-567` | **Standalone Orders Hidden & N+1 Loop**: `required: true` on `Lead` hides `leadId: null` orders; `GET /designs` runs sequential N+1 queries and checks `Array.isArray(enabledModules)` instead of object map. | Filter `DesignOrder.companyId` with `required: false` on `Lead`; batch existing `leadId` check; use `isModuleEnabledForCompany` helper. |
| 16 | `frontend/src/pages/orgs/CompaniesPage.jsx:9-21, 57` | **Missing `inventory` Toggle & Object-Map Reset**: `COMPANY_MODULES` omits `inventory`; line 57 resets object-map `enabledModules` to all enabled when editing. | Add `inventory` to `COMPANY_MODULES` and parse object-map `enabledModules` properly. |
| 17 | `backend/middleware/rateLimiters.js` & `backend/routes/publicSaas.js:121, 271, 304` | **Unused Rate Limiters & Weak Signup Password**: `publicContactLimiter` & `publicEsignLimiter` are unused; `/public/signup` allows 6-char passwords and omits `refreshToken`. | Mount dedicated limiters on `/contact` and `/esign/public/*`; enforce 8-char complexity + return `refreshToken` on signup. |
| 18 | `frontend/src/pages/quotations/QuotationPage.jsx:640-647, 1291, 1388` | **Mobile Split-Pane & Sign-Off Bug**: Split-pane breaks on mobile (`<= 768px`); sign-off prints `For M/s. {clientCompany} And {companyName}`. | Stack `#split-pane-container` on mobile in `index.css` and fix sign-off to `For {companyName}`. |

### P2 — Polish, Maintainability & Multi-Industry Refinements
- `backend/utils/industryPresets.js`: Add `ecommerce_retail` preset.
- `frontend/src/pages/design/DesignPage.jsx:96, 396-399`: Use `getTerm('opsLabel', 'Design Orders')` instead of hardcoded expo labels.
- `frontend/src/pages/saas/SaasConsolePage.jsx`: Add **Cancel Autopay** and **Export Tenant Data** buttons.
- `backend/models/AuditLog.js` & `backend/routes/uam.js:487`: Add `beforeUpdate`/`beforeDestroy` immutability hooks and remove `AuditLog.update` on user delete.
- `backend/routes/organizations.js:117`: Whitelist updatable fields in `PUT /api/organizations/:id`.
- `backend/routes/departments.js:304` & `attendance.js` / `staffSummary.js`: Standardize `process.env.TIMEZONE` and reuse `utils/tenantScope.js`; add automated smoke tests.

---

## 4. Debate Log Summary (3 Rounds + Boss Rejection Loop)

1. **Round 1 (Critique)**:
   - `Proposer Architect` caught the `AuthContext.jsx` infinite loading spinner (`setLoading(false)` missing in `if (token)`) and Socket.IO `HS256`/`tokenVersion`/`chat_server_*` gaps.
   - `Critical Challenger` flagged that `server.js` `chat_server_*` room joins must be server-verified, `Attendance` needs pre-index deduplication before adding a unique `(userId, date)` index, and `saasAdmin.js` `cancel-autopay` locks out users immediately.
   - `UX & Commercial Strategist` warned that naive backend locks on `leads.js` (`PUT`), `staffSummary.js`, `server.js` boot seeder, and `esign.js` expiry would break live workflows with `403`s unless paired with UI gating, non-finance field stripping, `expiresAt` backfill, and post-verify subscription cancellation.
2. **Round 2 (Synthesis)**: Merged all safeguards into a 4-Wave Master Plan.
3. **Boss Review Loop**:
   - **Submission 1 -> `REJECTED`**: `Boss Reviewer` rejected the plan for 7 remaining gaps: UAM rank hierarchy + `PUT` `departmentId`/`companyIds`/`managerId` validation, `permissions.js` cross-company role tampering, `staffSummary.js` self-salary edit + `extend-session`/`earned` leave bypass, `leads.js` `companyId` move & unscoped `DELETE`/`bulk-delete`, `esign.js` TOCTOU `LOCK.UPDATE`, `departments.js` `baseSalary` leak & `reassign-lead`, and `designs.js` `leadId: null` hiding + `CompaniesPage.jsx` `inventory` toggle.
   - **Submission 2 -> `BOSS APPROVED`**: All 7 objections were integrated into Waves 1–4 and approved by `Boss Reviewer`.

---

## 5. Final Approved Implementation Plan (Waves 1–4)

- **Wave 1 (Immediate P0 Runtime, Auth, Privilege Escalation & Socket Fixes)**: `AuthContext.jsx` `finally { setLoading(false) }`, fail-closed `tokenVersion` in `auth.js` + `server.js` (`HS256` + server-verified `chat_server_*` joins), `uam.js` rank hierarchy + scope/cycle checks + `tokenVersion` bump, `permissions.js` cross-company guard, and `Attendance` pre-index deduplication + unique `(userId, date)` index.
- **Wave 2 (Seeder, HR Fraud, Billing & Module Gating)**: Stop `dept_manager` boot overwrite in `server.js`, block `staffSummary.js` self-edits, cap `extend-session`, normalize `'earned'` leave in transaction, fix `saasAdmin.js` `cancelAtPeriodEnd: true` + post-verify old-sub cancellation + `SaasConsolePage.jsx` buttons, fix `designs.js` `leadId: null` + N+1 + `isModuleEnabledForCompany`, and fix `CompaniesPage.jsx` `inventory` toggle + object-map parsing.
- **Wave 3 (Leads, Departments, E-Sign & Public Hardening)**: `leads.js` `allowedCompanyIds` move check + `DELETE`/`bulk-delete` scope + non-finance field stripping + `LeadsPage.jsx` UI gating; `departments.js` `baseSalary` removal + `reassign-lead` scope; `esign.js` `LOCK.UPDATE` + `expiresAt` backfill/UI + PII masking; `publicSaas.js` + `LandingPage.jsx` `/api/public/config` Turnstile/OTP + dedicated rate limiters.
- **Wave 4 (Quotation UX, Consistency & Automated Smoke Tests)**: `QuotationPage.jsx` `Qty` column + mobile split-pane + sign-off fix + `taxCalculator.js` unification, `TIMEZONE` / `tenantScope.js` cleanup, and automated regression smoke tests.
