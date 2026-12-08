# MSME 45-Day Payment & Tax-Shield Copilot (V2 — High-Impact Stripe Edition)

**Hackathon Vertical:** Industries (Workflow Automation, Business Analytics, Intelligent Decision-Making)  
**Design Language:** Stripe Financial UI/UX (`#F6F9FC` canvas, `#0A2540` deep navy ink, `#635BFF` electric indigo accent, `1px solid #E3E8EE` hairlines, `tabular-nums`, segmented liquidity allocation bar, and slide-over audit drawers)  
**Target Stack:** Next.js (App Router) + TypeScript + Tailwind CSS + Supabase (PostgreSQL, Auth, Anonymous Sign-Ins, RLS, pgTAP) + Groq API + Resend API + Vercel

---

## 1. What Was Upgraded in V2 for Maximum High-Impact Score

To eliminate every gap that could cost points under the hackathon's **High Impact** (*problem alignment, working functionality, innovation, real-world usability*) and **Medium Impact** (*security, code quality, efficiency, testing*) criteria, V2 adds five concrete upgrades on top of the core Neuro-Symbolic Legal State Machine:

1. **Real Drag-and-Drop `.pdf` & `.txt` Invoice/PO Intake (Prompt 1 & Prompt 7):** Users and judges can drag-and-drop actual `.pdf` or `.txt` invoices/purchase orders (parsed client-side via `pdfjs-dist` before sending structured text to Groq) alongside raw text paste and 1-click sample documents.
2. **Current Late-2026 RBI Statutory Interest Rate (`5.75%` $\rightarrow$ `17.25% p.a.` Compounded Monthly) (Prompt 5):** Updated the Section 16 MSMED Act delayed-payment interest calculator to the prevailing **5.75% RBI Bank Rate** ($3 \times 5.75\% = 17.25\%$ p.a. compounded monthly), with a live editable RBI rate field so CFOs and auditors can model rate changes.
3. **One-Click Isolated Judge Sandbox Login (Prompt 3 & Prompt 6):** Judges view the dashboard immediately with zero login wall, and clicking **"Launch Editable Judge Demo (1-Click)"** (or any write action) silently runs `supabase.auth.signInAnonymously()` + `seed_judge_sandbox()` RPC to clone an isolated company ledger under strict `authenticated` Row Level Security (RLS)—zero passwords, zero cross-judge collisions.
4. **Udyam Registration Format Validator & Auto-Classifier (Prompt 2 & Prompt 7):** Validates standard `UDYAM-XX-00-0000000` registration numbers, classifies `Micro` / `Small` / `Medium` and `Manufacturing` / `Service` / `Trader`, and flags missing Udyam numbers on supplier bills (since unregistered suppliers do not trigger Section 37(2)(g) / 43B(h) disallowance, preventing unnecessary cash outflows).
5. **One-Click Vendor Settlement Advice & Statutory Compliance Certificate (Prompt 7):** Generates a printable/downloadable **Section 37(2)(g) / 43B(h) Tax-Shield Audit Summary & Payment Advice** for statutory auditors (Tax Audit Form 3CD Clause 22 verification) alongside the half-yearly **Form MSME-1 CSV** export.

---

## 2. Why This App Is Necessary (Not a Forced Wrapper)

Legacy accounting software (Tally, Zoho Books) computes due dates from **Invoice Date + Entered Credit Days**. If a buyer signs a Net-90 contract with a Micro manufacturer, standard ERPs schedule payment on Day 90—walking the business straight into a statutory tax penalty.

* **Neuro-Symbolic Legal State Machine:** Groq extracts unstructured terms from messy Purchase Orders, delivery challans, and quality-dispute emails, while a deterministic **PostgreSQL Trigger** enforces **Section 15 of the MSMED Act**—overriding illegal Net-60 or Net-90 contracts down to **45 calendar days**, cutting unwritten orders to **15 days**, starting the clock on **physical acceptance**, and **pausing/resetting the countdown** when a formal written defect objection is raised within 15 days.
* **March 31 Cash-vs-Tax Arbitrage Optimizer (Knapsack Solver):** An invoice dated March 25 with a 45-day contract is unpaid on March 31 but *not overdue*—so paying it on time in April preserves the current-year tax deduction, whereas an invoice already overdue on March 31 loses its deduction for the closed financial year under **Section 37(2)(g) of the Income-tax Act, 2025** (continuing Section 43B(h)). Our optimizer lets a CFO enter limited March cash (e.g., `₹13,00,000` against `₹37,50,000` in payables) and mathematically selects which exact bills to pay today to maximize tax savings per rupee spent.

---

## 3. Statutory Rules Matrix (Enforced in PostgreSQL)

| Purchase & Delivery Condition | Clock Start Date | Legal Payment Window | Financial Consequence if Unpaid Past March 31 |
| :--- | :--- | :--- | :--- |
| **No written agreement** (verbal/phone order) | Physical delivery / acceptance date | **15 calendar days** | 100% expense disallowed in current FY + 3x RBI Bank Rate (**17.25% p.a.**) compound interest |
| **Written agreement $\le$ 45 days** (e.g., Net 30) | Physical delivery / acceptance date | **Contractual days** (30 days) | Disallowed if statutory due date $\le$ March 31 and unpaid on March 31 |
| **Written agreement $>$ 45 days** (e.g., Net 60/90) | Physical delivery / acceptance date | **Capped at 45 calendar days** (law overrides PO) | ERP 90-day schedule overridden; disallowed if Day 45 falls $\le$ March 31 |
| **Written defect objection within 15 days** | Date supplier resolves defect | **15 or 45 days** from resolution date | Clock legally pauses during dispute and resets upon verified defect fix |
| **Medium enterprise, Trader, or Unregistered** | Not applicable | **Exempt from Sec. 37(2)(g) / 43B(h)** | Safe to pay per normal commercial terms; preserves late-March working capital |

---

## 4. Free Developer Accounts & Setup Checklist

1. **GitHub:** Single branch (`main`), public repo strictly **< 10 MB**.
2. **Supabase (Free Tier):** Create project $\rightarrow$ go to **Authentication $\rightarrow$ Providers** and toggle **Allow anonymous sign-ins** to **ON**. *(Open your live app 1 hour before judging so Supabase stays awake.)*
3. **GroqCloud (Free Tier):** Get `GROQ_API_KEY` from `console.groq.com` (`openai/gpt-oss-20b`).
4. **Resend (Free Tier):** Get `RESEND_API_KEY` from `resend.com` for idempotent 15-day and 5-day email alerts.
5. **Vercel (Free Tier):** Deploy directly from your `main` branch.

**`.env.local` keys:**  
`NEXT_PUBLIC_SUPABASE_URL`, `NEXT_PUBLIC_SUPABASE_ANON_KEY`, `SUPABASE_SERVICE_ROLE_KEY`, `GROQ_API_KEY`, `RESEND_API_KEY`, `ALERT_RECIPIENT_EMAIL`

---

## 5. Sequential Prompts to Copy-Paste into Antigravity

Run these **8 prompts in exact order** inside Antigravity. Wait for each prompt to finish and verify there are no build errors before running the next.

### Prompt 1: Stripe-Grade Next.js Shell, Design Tokens & Repo Guardrails
```text
Initialize a new Next.js (App Router, TypeScript, Tailwind CSS) project for "MSME Tax-Shield Copilot".

1. Enforce Hackathon Guardrails first:
   - Create a strict `.gitignore` excluding `node_modules/`, `.next/`, `.env*`, `*.log`, `.DS_Store`, and binary archives so the GitHub repository stays strictly under 10 MB.
   - Install `@supabase/supabase-js`, `lucide-react`, `openai` (for OpenAI-compatible Groq inference), and `pdfjs-dist` (for client-side PDF text extraction without server bloat).
   - Create `.env.example` with `NEXT_PUBLIC_SUPABASE_URL`, `NEXT_PUBLIC_SUPABASE_ANON_KEY`, `SUPABASE_SERVICE_ROLE_KEY`, `GROQ_API_KEY`, `RESEND_API_KEY`, and `ALERT_RECIPIENT_EMAIL`.

2. Configure a Stripe-inspired Design System in `src/app/globals.css` and `src/app/layout.tsx`:
   - Load `Inter` and `JetBrains Mono` from `next/font/google`.
   - Set canvas background to `#F6F9FC`, primary ink to `#0A2540`, secondary ink to `#425466`, hairline borders to `#E3E8EE`, and primary accent to `#635BFF` (Stripe Indigo).
   - Add utility classes for `tabular-nums`, crisp hairline cards (`bg-white border border-[#E3E8EE] rounded-lg`), and a top navigation bar with workspace badge ("Sahyadri Auto Components Pvt. Ltd. • FY 2026–27"), the One-Click Judge Sandbox bar, "Run Alert Check", "Audit & MSME-1 Export", and primary `#635BFF` "+ Parse Invoice / PO" CTA.

3. Set up clean folders: `src/app/api/`, `src/components/`, `src/lib/`, `supabase/migrations/`, and `supabase/tests/`.
```

### Prompt 2: Neuro-Symbolic Postgres Schema, Legal State Machine & 5 Demo Scenarios
```text
Create `supabase/migrations/001_initial_schema.sql` implementing our deterministic legal state machine and realistic demo ledger:

1. Tables:
   - `companies`: `id` (uuid pk), `owner_id` (uuid references auth.users), `name` (text), `tax_slab_rate` (numeric default 25.17), `available_cash_budget` (numeric default 1300000), `rbi_bank_rate` (numeric default 5.75), `created_at` (timestamptz).
   - `vendors`: `id` (uuid pk), `company_id` (uuid references companies on delete cascade), `name` (text not null), `udyam_number` (text), `enterprise_tier` (text check in ('Micro', 'Small', 'Medium')), `activity_type` (text check in ('Manufacturing', 'Service', 'Trader')), `is_43bh_eligible` (boolean), `created_at` (timestamptz).
   - `invoices`: `id` (uuid pk), `company_id` (uuid references companies on delete cascade), `vendor_id` (uuid references vendors on delete cascade), `invoice_number` (text not null), `amount` (numeric not null), `delivery_date` (date not null), `acceptance_date` (date not null), `has_written_agreement` (boolean default false), `agreed_credit_days` (integer default 0), `statutory_due_date` (date), `rule_applied_note` (text), `status` (text check in ('Pending', 'Disputed', 'Paid') default 'Pending'), `paid_date` (date), `alert_15d_sent` (boolean default false), `alert_5d_sent` (boolean default false), `created_at` (timestamptz).
   - `defect_objections`: `id` (uuid pk), `invoice_id` (uuid references invoices on delete cascade), `objection_date` (date not null), `reason` (text not null), `resolved_date` (date), `created_at` (timestamptz).

2. Deterministic Triggers:
   - Vendor trigger setting `is_43bh_eligible = (enterprise_tier IN ('Micro', 'Small') AND activity_type IN ('Manufacturing', 'Service') AND COALESCE(TRIM(udyam_number), '') <> '')`.
   - Invoice trigger `calculate_msme_statutory_deadline()` BEFORE INSERT OR UPDATE:
     - If `has_written_agreement = false`: `statutory_due_date = acceptance_date + INTERVAL '15 days'`, `rule_applied_note = 'Sec. 15 Unwritten Order Cap (15d)'`.
     - If `has_written_agreement = true` and `agreed_credit_days > 45`: `statutory_due_date = acceptance_date + INTERVAL '45 days'`, `rule_applied_note = 'Sec. 15 Override: Net-' || agreed_credit_days || ' capped to 45d'`.
     - If `has_written_agreement = true` and `agreed_credit_days <= 45`: `statutory_due_date = acceptance_date + MAKE_INTERVAL(days => agreed_credit_days)`, `rule_applied_note = 'Contractual Credit (' || agreed_credit_days || 'd)'`.
   - Defect objection trigger: when logged within 15 days of `delivery_date`, sets invoice `status = 'Disputed'` and updates `rule_applied_note = 'Clock Paused: Written Defect Objection'`; when `resolved_date` is set, updates invoice `acceptance_date = resolved_date`, sets `status = 'Pending'`, and recalculates `statutory_due_date`.

3. Seed public demo company (`id = '00000000-0000-0000-0000-000000000001'`, `available_cash_budget = 1300000`, `rbi_bank_rate = 5.75`) with 5 realistic invoices anchored around a March 23 year-end crunch:
   - Scenario A (Critical Pre-March 31): "Apex Precision Tools" (Micro, Manufacturing, `UDYAM-MH-26-0048291`), ₹12,00,000, due in 4 days (March 27) — triggers ₹3,02,040 cash-tax penalty if unpaid by March 31.
   - Scenario B (Contract Overridden): "Kaveri Industrial Packaging" (Small, Service, `UDYAM-MH-26-0091420`), ₹6,50,000, written Net-90 contract automatically overridden to 45 days (due March 30).
   - Scenario C (Late-March Safe Deferral): "Vega CNC Works" (Micro, Manufacturing, `UDYAM-MH-26-0077312`), ₹5,20,000, accepted March 18 with 45-day contract (due May 2 — safely crosses March 31 without disallowance if paid by May 2).
   - Scenario D (Disputed Clock Reset): "Shree Castings Pvt Ltd" (Micro, Manufacturing, `UDYAM-MH-26-0031105`), ₹4,80,000, formal defect objection raised on Day 8 and resolved 12 days later, shifting due date into April.
   - Scenario E (Exempt Working-Capital Saver): "Bharat Heavy Fasteners Ltd" (Medium, Manufacturing, `UDYAM-MH-26-0011904`), ₹9,00,000 — automatically tagged `Exempt from Sec. 37(2)(g) / 43B(h)`.
```

### Prompt 3: Row Level Security (RLS), One-Click Judge Sandbox RPC & pgTAP Security Tests
```text
Create `supabase/migrations/002_rls_security.sql` and `supabase/tests/rls_test.sql`:

1. In `002_rls_security.sql`:
   - Enable RLS on `companies`, `vendors`, `invoices`, and `defect_objections`.
   - Revoke `INSERT, UPDATE, DELETE` on all public tables from `anon`.
   - Allow `anon` read-only `SELECT` on the demo company (`00000000-0000-0000-0000-000000000001`) so judges can inspect the live deployment without logging in, while isolating `authenticated` users strictly by `companies.owner_id = auth.uid()`.
   - Create a `SECURITY DEFINER` RPC function `seed_judge_sandbox()` callable by `authenticated` users that checks if `auth.uid()` already owns a company; if not, creates a new company owned by `auth.uid()` and clones the 5 demo vendors, invoices, and defect objections from `00000000-0000-0000-0000-000000000001` into their isolated workspace (plus a `reset_judge_sandbox()` RPC to restore clean demo data in one click).

2. In `supabase/tests/rls_test.sql`:
   - Write a `pgTAP` test file (`BEGIN; SELECT plan(4); ... SELECT * FROM finish(); ROLLBACK;`) proving:
     1. `anon` cannot insert into `invoices`.
     2. Authenticated User A can read/write their own company invoices.
     3. Authenticated User B gets 0 rows when querying User A's company.
     4. Inserting a Net-90 written agreement automatically sets `statutory_due_date = acceptance_date + 45`.
```

### Prompt 4: Server-Side Groq AI Document Parser & Idempotent Resend Alerts
```text
Build two server-side API routes in `src/app/api/` (keeping all secrets strictly on the server):

1. `src/app/api/extract-invoice/route.ts`:
   - Accepts raw text extracted from an uploaded `.pdf` / `.txt` file or pasted Purchase Order, Invoice, or Quality Rejection email.
   - Calls Groq (`baseURL: "https://api.groq.com/openai/v1"`, model `"openai/gpt-oss-20b"`) with JSON mode to extract `vendor_name`, `udyam_number` (validating `UDYAM-XX-00-0000000` pattern), `enterprise_tier`, `activity_type`, `invoice_number`, `amount`, `delivery_date`, `has_written_agreement`, `agreed_credit_days`, and `detected_defect_dispute` (boolean).
   - Include a deterministic regex fallback parser if `GROQ_API_KEY` is missing or rate-limited (`429`) so the live demo never crashes.

2. `src/app/api/send-alerts/route.ts`:
   - Finds pending 43B(h)-eligible invoices within 15 days (`alert_15d_sent = false`) or 5 days (`alert_5d_sent = false`) of `statutory_due_date`.
   - Sends a crisp Stripe-styled HTML email via Resend (`https://api.resend.com/emails`) detailing the statutory due date, contract override rule applied, and March 31 cash tax at risk, then flips the boolean flag in Postgres so duplicate emails are never sent.
```

### Prompt 5: Stripe-Style Liquidity Arbitrage Optimizer (`src/components/LiquidityOptimizer.tsx`)
```text
Build the centerpiece interactive financial engine in `src/components/LiquidityOptimizer.tsx` using Stripe's clean card & segmented-bar aesthetic:

1. Interactive Cash Budget, Tax Slab & RBI Interest Controls:
   - Currency input & slider for **"Available Cash Before March 31 (₹)"** (defaulting to `₹13,00,000` against `₹37,50,000` total payables).
   - Corporate tax slab selector (`25.17% Sec. 115BAA`, `31.20% LLP/Firm`, `34.94% Higher Slab`).
   - Adjustable **RBI Bank Rate** input defaulting to **`5.75%`** (automatically computing statutory Section 16 MSMED Act delayed-payment interest at **3x RBI Bank Rate = `17.25% p.a.` compounded monthly**).
2. Algorithmic Payment Allocation Engine (Client-side Greedy Knapsack Solver):
   - Filter invoices whose `statutory_due_date <= '2027-03-31'` and `is_43bh_eligible = true` (the ONLY invoices that trigger March 31 expense disallowance).
   - Rank them by **Tax Rupees Saved per Rupee of Cash Spent** and deadline urgency, allocating the available cash budget to the highest-impact invoices first.
   - Classify remaining invoices into:
     - **"Pay Now (Shielded)"** (`#635BFF` indigo)
     - **"Unfunded — Cash-Tax Penalty Risk"** (`#DF1B41` crimson if budget is lowered below ₹18,50,000)
     - **"Safe to Defer to April"** (e.g., Vega CNC Works due May 2 — explains *why* paying in April preserves FY tax deductibility without wasting March liquidity)
     - **"Exempt Vendor"** (Medium enterprise or unregistered supplier — explains why cash is preserved).
3. Segmented Stripe Allocation Bar + 4 Crisp KPI Stat Cards with `tabular-nums`:
   - `Cash Tax Protected`, `Unfunded Tax Exposure`, `Working Capital Preserved (April Deferrals + Exempt)`, and `Avoided Compound Interest (3x RBI Rate = 17.25% p.a.)`.
```

### Prompt 6: One-Click Judge Sandbox Login (`src/components/JudgeSandboxBar.tsx`)
```text
Build a Stripe-styled One-Click Judge Sandbox flow using Supabase Anonymous Sign-Ins (`supabase.auth.signInAnonymously()`) so judges never have to type credentials:

1. Create `src/lib/judgeAuth.ts` and `src/components/JudgeSandboxBar.tsx`:
   - On initial load, fetch the public read-only demo company (`00000000-0000-0000-0000-000000000001`) if no `auth.uid()` session exists, so the dashboard renders in 0 clicks.
   - Display a crisp Stripe pill button in the top navigation bar: `"Launch Editable Judge Demo (1-Click)"`.
   - When clicked (or automatically triggered if a judge clicks "+ Parse Invoice / PO", "Mark Settled", or "Log Defect Objection" while in read-only mode), call `supabase.auth.signInAnonymously()`, invoke `supabase.rpc('seed_judge_sandbox')`, and switch the dashboard context to the judge's isolated editable `company_id`.
   - Once active, show an emerald status pill `"Judge Sandbox Active (Isolated RLS)"` alongside a `"Reset Demo"` button calling `supabase.rpc('reset_judge_sandbox')`.
```

### Prompt 7: Stripe-Style Ledger Table, Slide-Over Audit Drawer, Drag-and-Drop Parser & Compliance Exports
```text
Build the main ledger table, slide-over audit drawer, and compliance tools in `src/app/page.tsx` and `src/components/`:

1. **Stripe-Style Payables Ledger (`src/components/InvoiceLedgerTable.tsx`):**
   - Clean white card (`border-[#E3E8EE]`), filter tabs (`All Invoices`, `Pre-March 31 Risk`, `Contract Overridden`, `Disputed`, `Exempt`), uppercase `11px` tracking-wider column headers, and `#F8FAFC` row hover states.
   - Display: Vendor & Udyam badge (highlighting valid vs. unregistered Udyam status), Invoice # (`JetBrains Mono`), Amount (`tabular-nums`), Statutory Rule Applied (highlighting Net-90 -> 45d overrides), Statutory Due Date & Countdown pill, March 31 Tax Impact, and Optimizer Recommendation badge.

2. **Right-Hand Slide-Over Audit Drawer (`src/components/InvoiceAuditDrawer.tsx`):**
   - Clicking any invoice row slides open a Stripe-style right drawer showing:
     - Vertical step-by-step **Legal State Machine Timeline** (Delivery Date -> Acceptance Date -> Sec. 15 Rule Applied -> March 31 Cutoff Check).
     - Interactive **"Log Written Defect Objection"** form (validating the 15-day window from delivery) and **"Mark Defect Resolved"** button updating Supabase and recalculating the deadline live.
     - **"Mark Invoice Settled"** button + **"Download Form 3CD Clause 22 Audit Note"** button generating a clean printable/text statutory compliance voucher for auditors.

3. **AI Drag-and-Drop / Paste Invoice & PO Modal (`src/components/ParseInvoiceModal.tsx`):**
   - Include a Stripe-styled **drag-and-drop file upload zone** accepting `.pdf` and `.txt` invoices/POs (extracting text client-side via `pdfjs-dist` before sending to `/api/extract-invoice`) alongside a raw text paste box.
   - Include 2 one-click sample buttons (*"Sample 1: Net-90 PO from Micro Supplier"* and *"Sample 2: Quality Rejection Email"*) so judges can test instant AI extraction in 1 click without needing a file on hand.
   - Populate an editable verification form with Udyam format validation (`UDYAM-XX-00-0000000`) and save directly to Supabase.

4. **One-Click Form MSME-1 CSV Export:** Generates and downloads `Form_MSME1_HalfYearly_Disclosure.csv` for overdue Micro/Small payables.
```

### Prompt 8: Hackathon `README.md` & Final Verification
```text
Generate a complete, well-structured `README.md` covering all 6 mandatory hackathon sections:
1. **Problem**: The ₹20,991 crore delayed MSME payment crisis on MSME Samadhaan, the year-end expense disallowance trap under Section 37(2)(g) of the Income-tax Act, 2025 (continuing Section 43B(h)), and why legacy ERPs fail when contracts exceed 45 days.
2. **Chosen Vertical**: Industries (Workflow Automation, Business Analytics, Intelligent Decision-Making).
3. **Solution**: Overview of the Neuro-Symbolic Legal State Machine, March 31 Cash-vs-Tax Arbitrage Optimizer, Defect Objection clock-reset workflow, One-Click Judge Sandbox, Form 3CD Clause 22 audit vouchers, and Form MSME-1 CSV export.
4. **Approach**: Architecture explaining deterministic PostgreSQL triggers vs. Groq structured JSON extraction (with client-side PDF parsing and regex fallback), idempotent Resend alerts, Supabase Anonymous Sign-Ins + RLS + `pgTAP` security tests, and Stripe-inspired financial UI/UX.
5. **Technology Stack**: Next.js (App Router), TypeScript, Tailwind CSS, Supabase (PostgreSQL, Auth, Row Level Security, pgTAP), Groq API, Resend API, `pdfjs-dist`, and Vercel.
6. **Assumptions**: Statutory scope (Udyam-registered Micro/Small Manufacturing & Services covered; Medium, Traders, and unregistered vendors exempt), 15-day deemed acceptance rule, 3x prevailing RBI Bank Rate (5.75% -> 17.25% p.a. compounded monthly) interest calculation under Section 16 of the MSMED Act, and isolated per-judge sandbox seeding.
```

---

## 6. 60-Second Live Demo Walkthrough for Judges

1. **Zero-Wall Entry & 1-Click Judge Sandbox (10 sec):** Judges open your deployed URL, see the pre-seeded dashboard immediately, and click **"Launch Editable Judge Demo (1-Click)"** (or click any action directly) to enter an isolated editable ledger with zero password friction.
2. **Demonstrate the Arbitrage Optimizer (20 sec):** Drag the **Available Cash Before March 31** slider from `₹13,00,000` to `₹18,50,000`. Show how the engine prioritizes paying **Apex Precision Tools** (due Mar 27) and **Kaveri Packaging** (Net-90 overridden to Mar 30) to shield **₹4,65,645 in cash tax** plus **17.25% p.a. compound interest**, while smartly deferring **Vega CNC Works** (due May 2) and **Bharat Heavy Fasteners** (Medium/Exempt).
3. **Inspect Slide-Over Audit Drawer & Defect Clock Reset (15 sec):** Click **Kaveri Industrial Packaging** to show the Stripe legal timeline proving how Section 15 overrode a Net-90 contract down to 45 days, then resolve a quality objection on **Shree Castings Pvt Ltd** to watch the deadline shift live.
4. **Drag-and-Drop PDF/PO Parser & Compliance Exports (15 sec):** Click **+ Parse Invoice / PO**, drop a PDF/TXT invoice or click **Sample 1**, save it to the live ledger, and export **Form MSME-1 CSV**.

---

## 7. Pre-Submission Compliance Checklist

* [ ] **Supabase Anonymous Sign-Ins Enabled:** Toggle **Allow anonymous sign-ins** ON in Supabase Dashboard $\rightarrow$ Authentication $\rightarrow$ Providers.
* [ ] **Git Initialized Before Coding:** Confirm incremental commit history on a single branch.
* [ ] **Single Branch Only:** Verify `git branch -a` shows **only `main`** on GitHub.
* [ ] **Repository Under 10 MB:** Confirm GitHub repository size is **< 2 MB** (`node_modules` and `.next` excluded).
* [ ] **Supabase Active:** Open your deployed URL 1 hour before judging so Supabase Free Tier stays awake.
* [ ] **Incognito Test:** Test both your public GitHub URL and live Vercel URL in an incognito browser window before using Attempt 1 of 2.