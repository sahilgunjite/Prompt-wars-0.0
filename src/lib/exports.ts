import { diffDaysIso } from "./arbitrage.ts";
import { formatInr } from "./formatters.ts";
import type { Company, Invoice, InvoiceAllocation, TaxRegime } from "./types";

function escapeCsvCell(value: string | number | null | undefined): string {
  const raw = value === null || value === undefined ? "" : String(value);
  // Mitigate spreadsheet formula injection
  const safe = /^[=+\-@]/.test(raw) ? `'${raw}` : raw;
  if (/[",\r\n]/.test(safe)) {
    return `"${safe.replace(/"/g, '""')}"`;
  }
  return safe;
}

export type Msme1Bucket =
  | "Paid <= 45 Days (Other / TReDS)"
  | "Paid > 45 Days"
  | "Pending <= 45 Days"
  | "Pending > 45 Days"
  | "Pending Acceptance (Timely Sec. 2(b) Objection)";

export function classifyMsme1Bucket(
  invoice: Invoice,
  asOfDate: string
): { bucket: Msme1Bucket; elapsedDays: number | null } {
  if (!invoice.acceptance_date) {
    return {
      bucket: "Pending Acceptance (Timely Sec. 2(b) Objection)",
      elapsedDays: null,
    };
  }

  if (invoice.status === "Paid" && invoice.paid_date) {
    const elapsed = Math.max(0, diffDaysIso(invoice.acceptance_date, invoice.paid_date));
    return {
      bucket:
        elapsed <= 45 ? "Paid <= 45 Days (Other / TReDS)" : "Paid > 45 Days",
      elapsedDays: elapsed,
    };
  }

  const elapsed = Math.max(0, diffDaysIso(invoice.acceptance_date, asOfDate));
  return {
    bucket: elapsed <= 45 ? "Pending <= 45 Days" : "Pending > 45 Days",
    elapsedDays: elapsed,
  };
}

export function buildFormMsme1Csv(params: {
  companyName: string;
  invoices: Invoice[];
  asOfDate: string;
}): string {
  const headerLines = [
    "# DRAFT PREPARATION EXPORT — NOT AN OFFICIAL MCA FORM MSME-1 FILING",
    `# Company: ${params.companyName} | As-Of Date: ${params.asOfDate} | Scope: MCA S.O. 368(E) & S.O. 2751(E) (Micro & Small Mfg/Service Suppliers Only)`,
    "# Note: No NIL return required under S.O. 2751(E) when zero MSE dues exceed 45 days; confirm mid-period >45d settlements with Company Secretary.",
  ];

  const columns = [
    "Supplier Name",
    "Udyam Number",
    "Udyam Verification Status",
    "Enterprise Tier",
    "Activity Type",
    "Invoice Number",
    "Principal Amount (INR)",
    "Delivery Date",
    "Acceptance / Deemed Acceptance Date",
    "Statutory Payment Deadline",
    "Payment Status",
    "Paid Date",
    "Days From Acceptance",
    "MCA S.O. 2751(E) Disclosure Bucket",
    "Reason for Delay / Legal Note",
  ];

  const eligibleInvoices = params.invoices.filter(
    (inv) => inv.vendor?.is_43bh_eligible === true
  );

  const rows = eligibleInvoices.map((inv) => {
    const { bucket, elapsedDays } = classifyMsme1Bucket(inv, params.asOfDate);
    const delayReason =
      inv.status === "Disputed"
        ? `Clock paused under Sec. 2(b): written defect objection on ${inv.written_objection_date ?? "record"}`
        : bucket === "Pending > 45 Days" || bucket === "Paid > 45 Days"
          ? inv.rule_applied_note ?? "Delayed beyond 45 days from acceptance"
          : inv.rule_applied_note ?? "Within 45-day statutory window";

    return [
      inv.vendor?.name ?? "",
      inv.vendor?.udyam_number ?? "",
      inv.vendor?.eligibility_verified_at
        ? `Verified (${inv.vendor.eligibility_verified_at.slice(0, 10)})`
        : "Unverified",
      inv.vendor?.enterprise_tier ?? "",
      inv.vendor?.activity_type ?? "",
      inv.invoice_number,
      Number(inv.amount).toFixed(2),
      inv.delivery_date,
      inv.acceptance_date ?? "Pending Defect Removal",
      inv.final_statutory_payment_deadline ?? "Pending Defect Removal",
      inv.status,
      inv.paid_date ?? "",
      elapsedDays !== null ? elapsedDays : "N/A",
      bucket,
      delayReason,
    ]
      .map(escapeCsvCell)
      .join(",");
  });

  return [
    ...headerLines,
    columns.map(escapeCsvCell).join(","),
    ...rows,
  ].join("\r\n");
}

export function buildForm3CdClause22AuditNote(params: {
  company: Company | null;
  invoice: Invoice;
  allocation: InvoiceAllocation | undefined;
  taxRegime: TaxRegime;
  taxSlabRate: number;
  fyEndDate: string;
  asOfDate: string;
}): string {
  const { invoice, allocation, company, taxRegime, taxSlabRate, fyEndDate, asOfDate } =
    params;

  const provisionText =
    taxRegime === "ITA_1961_43BH"
      ? "Income-tax Act, 1961 — Section 43B(h) (applicable through FY 2025-26)"
      : "Income-tax Act, 2025 (Act 30 of 2025) — Section 37(2)(g) & Section 37(3) (applicable FY 2026-27 onward)";

  const verificationLabel = invoice.vendor?.eligibility_verified_at
    ? `Portal / Certificate Confirmed on ${invoice.vendor.eligibility_verified_at.slice(0, 10)} (${invoice.vendor.eligibility_source ?? "User Confirmed"})`
    : invoice.vendor?.udyam_format_valid
      ? "UNVERIFIED (Udyam syntax valid only — portal verification pending)"
      : "UNVERIFIED / EXEMPT";

  const taxImpact = allocation?.estimatedTaxImpact ?? 0;
  const accruedInt = allocation?.interest.actualAccruedInterest ?? 0;
  const projectedInt = allocation?.interest.projectedInterest ?? 0;
  const nominalRate = allocation?.interest.nominalAnnualRatePercent ?? 18.75;
  const effectiveRate = allocation?.interest.effectiveAnnualizedRatePercent ?? 20.45;

  return [
    "========================================================================",
    "INTERNAL AUDIT WORKING NOTE — NOT AN OFFICIAL FORM 3CD FILING",
    "Tax Audit Clause 22 Working Paper (MSMED Act Sec. 15/16/23 & Tax Deferral)",
    "========================================================================",
    `Prepared For Company   : ${company?.name ?? "Demo Workspace"}`,
    `As-Of Evaluation Date  : ${asOfDate} (FY Cutoff: ${fyEndDate})`,
    `Active Tax Provision   : ${provisionText}`,
    `Configured Tax Rate    : ${taxSlabRate.toFixed(3)}%`,
    "",
    "1. SUPPLIER CLASSIFICATION & UDYAM VERIFICATION",
    `   Vendor Name         : ${invoice.vendor?.name ?? "Unknown"}`,
    `   Udyam Number        : ${invoice.vendor?.udyam_number ?? "None Provided"}`,
    `   Udyam Reg. Date     : ${invoice.vendor?.udyam_registration_date ?? "Not Recorded"}`,
    `   Enterprise Tier     : ${invoice.vendor?.enterprise_tier ?? "Unknown"}`,
    `   Activity Type       : ${invoice.vendor?.activity_type ?? "Unknown"}`,
    `   Eligibility Status  : ${invoice.vendor?.supplier_eligibility_status ?? "Pending_Verification"}`,
    `   Verification Record : ${verificationLabel}`,
    "",
    "2. INVOICE & STATUTORY DEADLINE TRAIL (SEC. 2(b) & SEC. 15)",
    `   Invoice Number      : ${invoice.invoice_number}`,
    `   Principal Amount    : ${formatInr(Number(invoice.amount), 2)}`,
    `   Delivery Date       : ${invoice.delivery_date}`,
    `   Written Objection   : ${invoice.written_objection_date ?? "None within 15 days"}`,
    `   Objection Resolved  : ${invoice.objection_resolution_date ?? "N/A"}`,
    `   Deemed Acceptance   : ${invoice.deemed_acceptance_date ?? "N/A (Objection Raised)"}`,
    `   Acceptance Date     : ${invoice.acceptance_date ?? "Pending Defect Removal"}`,
    `   Appointed Day       : ${invoice.statutory_appointed_day ?? "Pending Defect Removal"}`,
    `   Written Agreement?  : ${invoice.has_written_agreement ? `Yes (${invoice.agreed_credit_days}d contractual)` : "No (15-day unwritten cap)"}`,
    `   Final Deadline      : ${invoice.final_statutory_payment_deadline ?? "Pending Defect Removal"}`,
    `   Interest Starts     : ${invoice.interest_commencement_date ?? "Pending Defect Removal"}`,
    `   Rule Applied        : ${invoice.rule_applied_note ?? "N/A"}`,
    `   Settlement Status   : ${invoice.status}${invoice.paid_date ? ` (Paid ${invoice.paid_date})` : ""}`,
    "",
    "3. TAX TIMING DEFERRAL & SEC. 16 COMPOUND INTEREST ESTIMATE",
    `   Optimizer Decision  : ${allocation?.category ?? invoice.status}`,
    `   Decision Rationale  : ${allocation?.reason ?? "N/A"}`,
    `   Estimated Tax Impact: ${formatInr(taxImpact, 2)} (Timing deferral to year of actual payment; not permanent tax loss)`,
    `   Sec. 16 Rate (3xRBI): ${nominalRate.toFixed(2)}% p.a. nominal (${effectiveRate.toFixed(2)}% effective annualized, monthly rests)`,
    `   Actual Accrued Int. : ${formatInr(accruedInt, 2)} (to ${asOfDate})`,
    `   Projected +30d Int. : ${formatInr(projectedInt, 2)} (estimate subject to MSEFC adjudication)`,
    "   Sec. 23 Tax Rule    : Interest payable under Sec. 16 is permanently disallowed as an income-tax deduction.",
    "========================================================================",
  ].join("\n");
}

export function triggerTextDownload(
  filename: string,
  content: string,
  mimeType: string
): void {
  const blob = new Blob([content], { type: mimeType });
  const url = URL.createObjectURL(blob);
  const a = document.createElement("a");
  a.href = url;
  a.download = filename;
  document.body.appendChild(a);
  a.click();
  document.body.removeChild(a);
  URL.revokeObjectURL(url);
}
