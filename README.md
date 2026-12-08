# MSME 45-Day Payment & Tax-Shield Copilot

> **Disclaimer:** All pre-loaded company and supplier records in the public demo workspace (`Sahyadri Auto Components Pvt. Ltd.`) are **synthetic test data**. Statutory calculations, Section 16 compound-interest estimates, Form MSME-1 CSV exports (`DRAFT PREPARATION EXPORT — NOT AN OFFICIAL MCA FORM MSME-1 FILING`), and Form 3CD Clause 22 notes (`INTERNAL AUDIT WORKING NOTE — NOT AN OFFICIAL FORM 3CD FILING`) are decision-support estimates and do not constitute legal, tax, or statutory filing advice.

---

## 1. Chosen Vertical

**Industries (Workflow Automation, Business Analytics, Intelligent Decision-Making)** — specifically B2B accounts payable compliance, working-capital liquidity allocation, and statutory tax-audit readiness for Indian enterprises procuring from Micro and Small suppliers.

---

## 2. Identified Problem

Under **Section 15** of the **MSMED Act, 2006**, buyers must pay Micro and Small suppliers within **15 days** (if no written agreement exists) or the agreed period **capped at 45 calendar days** from the day of acceptance or deemed acceptance (`Sec. 2(b)`). Under **Section 43B(h)** of the Income-tax Act, 1961 (through FY 2025–26) and **Section 37(2)(g) & Section 37(3)** of the Income-tax Act, 2025 (from FY 2026–27 onward), sums payable to Micro and Small enterprises remaining unpaid past the Section 15 limit at financial year-end are **disallowed as a deduction in that year and deferred to the year of actual payment** (with no ITR-filing grace period). In addition, **Section 16** imposes compound interest with monthly rests at **3× the RBI Bank Rate**, which is **permanently non-deductible** under **Section 23**.

Standard ERPs and accounting tools fail here because they:

1. Compute due dates from `Invoice Date + Entered Credit Days` (e.g., scheduling a Net-90 contract at 90 days instead of enforcing the 45-day statutory cap).
2. Ignore Section 2(b) physical delivery/deemed acceptance and written defect-objection resets (valid only if raised within 15 days of delivery).
3. Treat Medium enterprises, Traders (`NIC 45/46/47`), and unverified/unregistered vendors identically to eligible Micro/Small Manufacturing and Service suppliers, wasting scarce March liquidity.
4. Provide no constrained optimization when year-end cash (`e.g., ₹13,00,000`) is lower than total pending payables (`e.g., ₹37,50,000`).

---

## 3. Proposed Solution

**MSME 45-Day Payment & Tax-Shield Copilot** combines a deterministic PostgreSQL legal state machine, an exact 0/1 Knapsack liquidity optimizer, an isolated one-click Judge Sandbox, AI-assisted document extraction with deterministic rule fallback, idempotent Brevo alerts, and draft compliance exports:

- **Deterministic Sec. 2(b) & Sec. 15 Legal State Machine (PostgreSQL Triggers):** Tracks the full 9-date model (`delivery_date`, `written_objection_date`, `objection_resolution_date`, `deemed_acceptance_date`, `acceptance_date`, `statutory_appointed_day`, `final_statutory_payment_deadline`, `interest_commencement_date`, and `rule_applied_note`), overriding Net-60/Net-90 agreements down to 45 days, unwritten orders to 15 days, and rejecting out-of-window (`>15d`) defect objections.
- **Cash-vs-Tax Arbitrage Optimizer (Exact 0/1 Knapsack):** Selects the optimal non-split subset of pending `Eligible` invoices due on or before the March 31 FY cutoff to maximize estimated tax deduction protected within available cash, while preserving cash on April/May maturities (`Safe to Defer`), `Disputed` Sec. 2(b) bills, and `Exempt` vendors.
- **Section 16 Monthly-Rests Interest Engine:** Queries historical `rbi_bank_rates` (including `6.25%` effective `2026-12-04` → `18.75% p.a.` nominal / `20.45%` effective annualized) or a manual override, separating **Actual Accrued Interest** from **+30d Projected Interest**.
- **Hybrid Document Intake (`pdfjs-dist` + Groq + Deterministic Fallback):** Extracts fields from `.pdf`/`.txt` uploads or pasted text (`422 OCR_REQUIRED` on scanned image PDFs without text), always feeding an editable human verification form where Udyam format validity (`UDYAM-XX-00-0000000`) is strictly separated from portal verification (`eligibility_verified_at`).
- **One-Click Isolated Judge Sandbox & Idempotent Brevo Alerts:** Zero-login read-only demo view (`00000000-0000-0000-0000-000000000001`), 1-click anonymous sign-in (`seed_judge_sandbox()` / `reset_judge_sandbox()`) under strict Row Level Security, and atomic claim-locked Brevo 15-day / 5-day email alerts.
- **Draft Compliance Exports:** Form MSME-1 CSV aligned with MCA `S.O. 2751(E)` 4-bucket disclosures and Form 3CD Clause 22 audit working notes.

---

## 4. Approach and Logic

1. **Neuro-Symbolic Separation:** LLMs (`Groq` `openai/gpt-oss-20b` via native `fetch`, falling back automatically to `src/lib/ruleParser.ts`) are used **only** for unstructured text extraction. They never determine statutory deadlines, eligibility, tax disallowance, or payment selection.
2. **Exact 0/1 Knapsack (`src/lib/arbitrage.ts`):** For `N <= 25` pre-FY-end eligible pending invoices, an exact branch-and-bound solver finds the optimal non-split subset maximizing `amount * (taxSlabRate / 100)` within `availableCashBudget`, breaking ties by earliest `final_statutory_payment_deadline` and then smaller cash spend. For `N > 25`, a scaled 0/1 dynamic programming fallback runs.
3. **Database-Enforced Integrity (`supabase/migrations/`):**
   - Composite foreign keys `(company_id, vendor_id)` and `(company_id, invoice_id)` prevent cross-tenant references.
   - `sync_vendor_eligibility()`, `calculate_msme_statutory_deadline()`, `validate_defect_objection()`, and `handle_defect_objection()` execute deterministically in PostgreSQL (`SET search_path = ''`).
   - Row Level Security (`002_rls_security.sql`) isolates authenticated/anonymous sandboxes via `owner_id = (SELECT auth.uid())` while restricting `anon` to read-only `SELECT` on the synthetic demo company.
4. **Atomic Alert Claiming (`src/app/api/send-alerts/route.ts`):** Requires either `CRON_SECRET` or a verified Supabase user JWT owning `companyId`. Claims eligible rows with `alert_15d_claimed_at` / `alert_5d_claimed_at` before calling Brevo, flipping `alert_*_sent = true` only on HTTP `201`.

---

## 5. Technology Stack

- **Frontend & API Routes:** Next.js 15 (App Router), React 19, TypeScript, Tailwind CSS v4, `lucide-react`
- **Database, Auth & Security:** Supabase (PostgreSQL 17, Anonymous Sign-Ins, Row Level Security, `SECURITY DEFINER` Sandbox RPCs, `pgTAP` test suite)
- **AI Extraction & PDF Parsing:** Groq REST API (`openai/gpt-oss-20b` via native `fetch` + deterministic TypeScript fallback `ruleParser.ts`), `pdfjs-dist` (client-side PDF text extraction)
- **Email Alerts & Scheduling:** Brevo Transactional Email API (`v3/smtp/email` via native `fetch`), Vercel Cron (`vercel.json`)
- **Hosting:** Vercel

---

## 6. Working Methodology

1. **Zero-Click Inspection:** Open the dashboard to view the 5 synthetic demo scenarios anchored at `2027-03-23` under FY 2026–27 (`Sec. 37(2)(g)`).
2. **Interactive Cash-vs-Tax Optimization:** Adjust the cash slider (`₹13,00,000` → `₹18,50,000`), toggle tax regime (`Sec. 43B(h)` vs `Sec. 37(2)(g)`), or test an RBI Bank Rate scenario override.
3. **1-Click Judge Sandbox:** Click **Launch Editable Judge Demo (1-Click)** (or perform any write action) to enter an isolated RLS-protected sandbox cloned via `seed_judge_sandbox()`, and click **Reset Demo** at any time to restore the baseline.
4. **Sec. 2(b) Defect & Settlement Flow:** Open **Shree Castings Pvt Ltd** (`Disputed`) in the Audit Drawer and click **Mark Defect Resolved** to watch `acceptance_date` and `final_statutory_payment_deadline` recalculate live in PostgreSQL; try logging a `>15d` objection on another invoice to see the database trigger reject it.
5. **Document Parsing & Exports:** Use **+ Parse Invoice / PO** (drop `.pdf`/`.txt` or click Sample 1 / Sample 2), confirm Udyam verification, run **Run Alert Check**, and download **Form MSME-1 Draft CSV** or **Form 3CD Clause 22 Working Note**.

---

## 7. Assumptions & Scope Boundaries

- **Statutory Scope:** Disallowance under Sec. 43B(h) / Sec. 37(2)(g) and Sec. 15–16 applies to Udyam-registered **Micro and Small** Manufacturing/Service suppliers. **Medium** enterprises, **Retail/Wholesale Traders (`NIC 45/46/47`)**, and **Unregistered** vendors are treated as exempt (`Not_Eligible`).
- **Prospective Udyam & Unverified Status:** Syntax validity (`UDYAM-XX-00-0000000`) never auto-verifies registration. Until confirmed (`eligibility_verified_at`), or if Udyam registration post-dates supply (`Historical_Status_Review`), the supplier is not treated as `Eligible`.
- **Day-0 & Partial-Month Conventions:** `acceptance_date` follows actual delivery/service date (or defect removal date if a timely written objection was raised within 15 days). Sec. 16 monthly-rests compound interest uses 30-day month proration for partial months as an estimate subject to MSEFC adjudication.
- **Tax Deferral Framing:** Disallowed amounts under Sec. 43B(h) / Sec. 37(2)(g) are **timing deferrals** (deductible in the year of actual payment), whereas Sec. 16 interest is permanently disallowed under Sec. 23.

---

## Local Setup & Environment Variables

1. Clone the repository and install dependencies:
   ```bash
   npm install
   ```
2. Copy `.env.example` to `.env.local` and fill in your credentials:
   ```env
   NEXT_PUBLIC_SUPABASE_URL=https://your-project-id.supabase.co
   NEXT_PUBLIC_SUPABASE_ANON_KEY=your-supabase-anon-key
   SUPABASE_SERVICE_ROLE_KEY=your-supabase-service-role-key
   GROQ_API_KEY=your-groq-api-key
   BREVO_API_KEY=your-brevo-api-key
   BREVO_SENDER_EMAIL=alerts@example.com
   ALERT_RECIPIENT_EMAIL=cfo@example.com
   CRON_SECRET=your-random-cron-secret
   ```
3. In Supabase Dashboard → **Authentication → Providers**, enable **Allow anonymous sign-ins**.
4. Apply `supabase/migrations/001_initial_schema.sql` and `supabase/migrations/002_rls_security.sql` to your Supabase database.
5. Run checks and start the dev server:
   ```bash
   npm test
   npx tsc --noEmit
   npm run lint
   npm run dev
   ```

### Scheduled Alerts (`vercel.json`)

`vercel.json` configures a daily cron job hitting `/api/send-alerts` (`0 9 * * *`). Set `CRON_SECRET` in Vercel Environment Variables so Vercel authenticates scheduled invocations cleanly.
