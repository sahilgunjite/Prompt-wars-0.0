# TaxShield — MSME 45-Day Payment & Tax-Shield Copilot

**Deterministic MSMED Act Section 15/16 deadline enforcement, Section 37(2)(g)/43B(h) cash-vs-tax knapsack optimization, and audit-ready compliance workflows for Indian B2B finance teams.**

> **Live Deployment:** https://prompt-wars-0-0.vercel.app
> **Synthetic Data & Legal Disclaimer:** All pre-loaded supplier and invoice records (`Sahyadri Auto Components Pvt. Ltd.`) are **synthetic test data**. Section 16 compound-interest figures, Form MSME-1 CSV exports (`DRAFT PREPARATION EXPORT — NOT AN OFFICIAL MCA FORM MSME-1 FILING`), and Form 3CD Clause 22 notes (`INTERNAL AUDIT WORKING NOTE — NOT AN OFFICIAL FORM 3CD FILING`) are decision-support estimates and not formal legal, tax, or statutory filings.

---

## 1. Problem Statement

Under **Section 15** of India's **MSMED Act, 2006**, buyers must pay Micro and Small suppliers within **15 days** (if no written agreement exists) or the agreed period **capped at 45 calendar days** from acceptance or deemed acceptance (`Sec. 2(b)`). Under **Section 43B(h)** of the Income-tax Act, 1961 (through FY 2025–26) and **Section 37(2)(g) & Section 37(3)** of the Income-tax Act, 2025 (FY 2026–27 onward), unpaid Micro and Small supplier balances past the Section 15 limit at year-end are **disallowed as a tax deduction in that year and deferred to the year of actual payment**. Late payments also trigger **Section 16** compound interest with monthly rests at **3× the RBI Bank Rate** (`18.75% p.a.` nominal at `6.25%` RBI rate), which is permanently non-deductible under **Section 23**.

Standard ERPs fail because they compute due dates from `Invoice Date + Entered Credit Days` (e.g., scheduling Net-90 terms at 90 days instead of capping at 45), ignore Section 2(b) 15-day defect-objection resets, fail to exempt Medium enterprises/Traders/unregistered vendors, and offer no constrained optimization when year-end cash (`₹13,00,000`) is lower than total payables (`₹37,50,000`).

---

## 2. Chosen Vertical

**Industrial / Business Environment** (`Campus & Industries | Build Smarter Ecosystems`) — B2B accounts payable compliance, working-capital liquidity allocation, and tax-audit readiness.

---

## 3. Solution Overview & Key Features

- **Neuro-Symbolic Legal State Machine (PostgreSQL Triggers):** Tracks the 9-date Sec. 2(b)/15 model (`delivery_date`, `written_objection_date`, `objection_resolution_date`, `deemed_acceptance_date`, `acceptance_date`, `statutory_appointed_day`, `final_statutory_payment_deadline`, `interest_commencement_date`, `rule_applied_note`), overriding Net-60/90 contracts to 45d, unwritten orders to 15d, and rejecting out-of-window (`>15d`) defect objections.
- **Exact 0/1 Knapsack Cash-vs-Tax Arbitrage Simulator:** Selects the optimal non-split subset of pending `Eligible` invoices due on or before the March 31 FY cutoff within available cash (`₹0`–`₹25L+` slider & `₹5L / ₹13L / ₹25L` presets), preserving working capital on April/May maturities, disputed bills, and exempt suppliers.
- **Section 16 Monthly-Rests Interest Engine:** Queries historical `rbi_bank_rates` (`6.25%` effective `2026-12-04` → `18.75% p.a.` nominal / `20.45%` effective annualized) or a manual override, separating **Actual Accrued** from **+30d Projected** interest.
- **One-Click Isolated Judge Sandbox (Zero Login Wall):** Visitors inspect the read-only demo immediately (`00000000-0000-0000-0000-000000000001`), and clicking any write action (or **Launch Editable Demo**) silently activates an anonymous RLS-isolated company via `seed_judge_sandbox()` / `reset_judge_sandbox()`.
- **AI-Assisted Document Intake + Deterministic Fallback:** Client-side PDF parsing (`pdfjs-dist`, returning `422 OCR_REQUIRED` on empty scanned PDFs) + Groq (`openai/gpt-oss-20b` via native `fetch`) with automatic fallback to `src/lib/ruleParser.ts`, feeding an editable 6-field verification drawer.
- **Idempotent Brevo Deadline Alerts & Draft Compliance Exports:** Atomic claim-locked 15-day / 5-day email alerts via Brevo (`POST /api/send-alerts`), one-click **Form MSME-1 Draft CSV** (`S.O. 2751(E)` 4-bucket schedule), and **Form 3CD Clause 22 & Payment Settlement Vouchers**.

---

## 4. Working Methodology & 60-Second Demo Walkthrough

1. **Zero-Wall Read-Only Entry:** Opening the app loads the pre-seeded FY 2026–27 year-end crunch (`₹13,00,000` cash budget vs. `₹37,50,000` total payables across 5 synthetic MSME/non-MSME scenarios) in read-only mode without requiring credentials.
2. **One-Click Isolated Sandbox:** Clicking **Launch Editable Demo** (or any write action) invokes Supabase Anonymous Sign-In + `seed_judge_sandbox()` to clone an isolated ledger scoped to `owner_id = auth.uid()` under Row Level Security.
3. **Document Intake & Verification:** Uploading a digital `.pdf`/`.txt` invoice or selecting a sample extracts structured fields via `/api/extract-invoice` (Groq + deterministic regex fallback) into an editable 6-field verification drawer before PostgreSQL triggers assign `statutory_appointed_day` and `final_statutory_payment_deadline`.
4. **0/1 Knapsack Cash-vs-Tax Simulation:** Adjusting available March 31 cash, tax regime (`Sec. 37(2)(g)` vs. `Sec. 43B(h)`), corporate tax slab, and RBI Bank Rate recomputes the exact subset of bills to settle now vs. defer safely into April/May.
5. **Defect Clock Reset & Compliance Exports:** Finance teams can log or resolve a Section 2(b) written defect objection (within 15 days of delivery), mark invoices settled, trigger idempotent Brevo deadline alerts (`/api/send-alerts`), and export draft **Form MSME-1 CSV** and **Form 3CD Clause 22** working notes.

---

## 5. Architecture & Approach

```mermaid
flowchart LR
  UI["Next.js App Router UI (TaxShield)"] -->|"PDF/TXT Text"| Extract["/api/extract-invoice (Groq + ruleParser fallback)"]
  UI -->|"0/1 Knapsack + Sec. 16"| Engine["src/lib/arbitrage.ts (Deterministic TS)"]
  UI -->|"Anon Auth + RLS"| Supa[("Supabase PostgreSQL 17 + Triggers")]
  UI -->|"Bell / Cron"| Alerts["/api/send-alerts (Atomic Claim Lock)"]
  Alerts -->|"SMTP API (HTTP 201)"| Brevo["Brevo Transactional Email"]
  Supa -->|"Sec. 2(b) / Sec. 15 / Udyam"| Triggers["PL/pgSQL Triggers + Composite FKs"]
```

1. **Determinism First:** LLMs (`Groq`) only extract unstructured text into an editable verification form. All statutory dates, Udyam eligibility, interest compounding, and knapsack selections are 100% deterministic.
2. **Database-Enforced Integrity:** Composite FKs `(company_id, vendor_id)` and `(company_id, invoice_id)` prevent cross-tenant references; RLS policies restrict `anon` to read-only demo reads and isolate authenticated/sandbox users by `owner_id = (SELECT auth.uid())`.
3. **API Hardening:** Security headers in [next.config.ts](next.config.ts), sliding-window IP rate limiting + same-origin validation in [src/lib/rateLimit.ts](src/lib/rateLimit.ts), and atomic `alert_*_claimed_at` locks in `/api/send-alerts`.

---

## 6. Technology Stack

- **Frontend & API:** Next.js 15 (App Router), React 19, TypeScript, Tailwind CSS v4, `lucide-react`
- **Database & Auth:** Supabase (PostgreSQL 17, Anonymous Sign-Ins, Row Level Security, `SECURITY DEFINER` Sandbox RPCs, `pgTAP`)
- **AI & Document Parsing:** Groq REST API (`openai/gpt-oss-20b` via native `fetch` + deterministic TS `ruleParser.ts`), `pdfjs-dist`
- **Alerts & Scheduling:** Brevo Transactional Email API (`v3/smtp/email`), Vercel Cron (`vercel.json`)
- **Quality & CI:** ESLint, Prettier, Node native test runner (`node --test --experimental-test-coverage`), GitHub Actions

---

## 7. Project Structure

```text
.
├── .github/workflows/ci.yml        # Lint, format check, typecheck, coverage tests, build
├── supabase/
│   ├── migrations/
│   │   ├── 001_initial_schema.sql  # Tables, RBI rates, Sec. 2(b)/15 triggers, 5-scenario seed
│   │   └── 002_rls_security.sql    # RLS policies & seed/reset_judge_sandbox() RPCs
│   └── tests/rls_test.sql          # 8-assertion pgTAP security & trigger suite
├── src/
│   ├── app/
│   │   ├── api/extract-invoice/    # Groq + deterministic rule fallback API (422/429/200)
│   │   ├── api/send-alerts/        # Idempotent Brevo 15d/5d alert API (CRON_SECRET or JWT)
│   │   ├── globals.css             # Design tokens, focus-visible, reduced-motion, print styles
│   │   └── page.tsx                # App shell, lazy-loaded drawers/views, debounced search
│   ├── components/                 # SidebarNav, TopBar, DashboardView, LiquidityOptimizer, drawers
│   └── lib/
│       ├── arbitrage.ts            # Exact 0/1 Knapsack solver + Sec. 16 monthly-rests engine
│       ├── exports.ts              # Form MSME-1 CSV & Form 3CD Clause 22 working note builders
│       ├── invoiceStatus.ts        # Shared status pills & plain-English rule tooltips
│       ├── judgeAuth.ts            # Anonymous sandbox auth & workspace snapshot loader
│       ├── rateLimit.ts            # Sliding-window rate limiter, IP helper, control-char sanitizer
│       ├── ruleParser.ts           # Deterministic regex PO/invoice/Udyam extractor
│       └── __tests__/              # Node unit & edge-case tests
├── next.config.ts                  # Security headers & pdfjs-dist webpack config
├── vercel.json                     # Daily cron schedule for /api/send-alerts
└── LICENSE                         # MIT License
```

---

## 8. Setup, Environment Variables & Running Locally

1. **Install dependencies** (requires Node.js 22+ / 24+):
   ```bash
   npm install
   ```
2. **Configure environment variables:** Copy `.env.example` to `.env.local` and supply your values:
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
3. **Configure Supabase:**
   - Enable **Authentication → Providers → Allow anonymous sign-ins**.
   - Run `supabase/migrations/001_initial_schema.sql` and `supabase/migrations/002_rls_security.sql`.
4. **Start development server:**
   ```bash
   npm run dev
   ```

---

## 9. Testing & Verification

```bash
npm run format:check   # Prettier check
npm run lint           # ESLint (0 warnings)
npm run typecheck      # TypeScript strict check
npm run test:coverage  # Node native test suite with coverage report (18/18 tests)
npm run build          # Production Next.js build
```

---

## 10. Assumptions, Limitations & Future Scope

- **Assumptions:** Disallowance under Sec. 43B(h) / Sec. 37(2)(g) applies to Udyam-verified **Micro & Small** Manufacturing/Service suppliers. Medium enterprises, Retail/Wholesale Traders (`NIC 45/46/47`), and Unregistered suppliers are exempt. Udyam syntax (`UDYAM-XX-00-0000000`) is separated from portal verification (`eligibility_verified_at`). Sec. 16 monthly-rests compounding uses 30-day partial-month proration as an estimate subject to MSEFC adjudication.
- **Limitations:** No direct government Udyam API integration (requires manual portal confirmation checkbox); scanned image PDFs require external OCR before extraction; in-memory rate limiting resets per serverless instance cold start.
- **Future Scope:** Automated Udyam NIC-code verification API integration, client-side Tesseract WASM OCR for scanned PDFs, ERP webhook sync (Tally/Zoho Books), and multi-company CA portfolio views.

---

## Contributing & License

Pull requests are welcome on `main` (keep `npm run lint`, `npm run typecheck`, `npm test`, and `npm run build` green). Licensed under the [MIT License](LICENSE).
