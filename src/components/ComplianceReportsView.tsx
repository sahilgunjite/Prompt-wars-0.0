"use client";

import { BookOpen, Download, FileSpreadsheet, FileText } from "lucide-react";
import { classifyMsme1Bucket } from "@/lib/exports";
import { formatInr, formatShortDate } from "@/lib/formatters";
import type { Invoice, TaxRegime } from "@/lib/types";

interface ComplianceReportsViewProps {
  invoices: Invoice[];
  taxRegime: TaxRegime;
  asOfDate: string;
  onExportMsme1: () => void;
  onDownloadAuditNote: (invoice: Invoice) => void;
}

export function ComplianceReportsView({
  invoices,
  taxRegime,
  asOfDate,
  onExportMsme1,
  onDownloadAuditNote,
}: ComplianceReportsViewProps) {
  const eligibleInvoices = invoices.filter((i) => i.vendor?.is_43bh_eligible);

  return (
    <div className="space-y-6">
      <div className="flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
        <div>
          <h1 className="text-2xl font-bold tracking-tight text-[#111827]">
            Compliance Reports &amp; Legal Rules
          </h1>
          <p className="mt-0.5 text-sm text-[#6B7280]">
            Draft MCA Form MSME-1 half-yearly schedule, Form 3CD Clause 22 working papers,
            and statutory rules
          </p>
        </div>
        <button
          type="button"
          onClick={onExportMsme1}
          className="inline-flex w-full cursor-pointer items-center justify-center gap-2 rounded-xl bg-[#1864F2] px-4 py-2.5 text-sm font-semibold text-white shadow-sm hover:bg-[#1557D0] sm:w-auto"
        >
          <Download className="h-4 w-4" />
          Download Form MSME-1 Draft CSV
        </button>
      </div>

      {/* Form MSME-1 Preview Table */}
      <div className="saas-card min-w-0 overflow-hidden">
        <div className="flex flex-wrap items-center justify-between gap-2 border-b border-[#E8EEF5] px-5 py-4">
          <div className="flex items-center gap-2">
            <FileSpreadsheet className="h-4 w-4 text-[#1864F2]" />
            <h2 className="text-base font-semibold text-[#111827]">
              MCA Form MSME-1 Draft Preview (S.O. 2751(E))
            </h2>
          </div>
          <span className="rounded-full bg-amber-50 px-3 py-0.5 text-[11px] font-semibold text-amber-800">
            DRAFT PREPARATION EXPORT — NOT AN OFFICIAL MCA FILING
          </span>
        </div>

        <div className="overflow-x-auto overscroll-x-contain">
          <table className="w-full min-w-[700px] border-collapse text-left text-xs">
            <thead>
              <tr className="border-b border-[#E8EEF5] bg-[#F5F7FB] font-semibold text-[#6B7280]">
                <th className="px-5 py-3">Supplier &amp; Udyam</th>
                <th className="px-4 py-3">Invoice #</th>
                <th className="px-4 py-3">Acceptance</th>
                <th className="px-4 py-3 text-right">Amount</th>
                <th className="px-4 py-3">S.O. 2751(E) Bucket</th>
                <th className="px-4 py-3 text-right">Clause 22 Note</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-[#E8EEF5]">
              {eligibleInvoices.map((inv) => {
                const { bucket, elapsedDays } = classifyMsme1Bucket(inv, asOfDate);
                return (
                  <tr key={inv.id} className="hover:bg-[#F5F7FB]/60">
                    <td className="px-5 py-3.5">
                      <div className="font-semibold text-[#111827]">
                        {inv.vendor?.name}
                      </div>
                      <div className="font-mono text-[11px] text-[#6B7280]">
                        {inv.vendor?.udyam_number}
                      </div>
                    </td>
                    <td className="px-4 py-3.5 font-mono font-medium text-[#111827]">
                      {inv.invoice_number}
                    </td>
                    <td className="px-4 py-3.5 text-[#6B7280]">
                      {inv.acceptance_date
                        ? `${formatShortDate(inv.acceptance_date)} (${elapsedDays}d)`
                        : "Pending Fix"}
                    </td>
                    <td className="tabular-nums px-4 py-3.5 text-right font-semibold text-[#111827]">
                      {formatInr(Number(inv.amount))}
                    </td>
                    <td className="px-4 py-3.5">
                      <span className="rounded-full bg-blue-50 px-2.5 py-0.5 text-[11px] font-semibold text-[#1864F2]">
                        {bucket}
                      </span>
                    </td>
                    <td className="px-4 py-3.5 text-right">
                      <button
                        type="button"
                        onClick={() => onDownloadAuditNote(inv)}
                        className="inline-flex cursor-pointer items-center gap-1 rounded-lg border border-[#E8EEF5] px-2.5 py-1 text-[11px] font-semibold text-[#111827] hover:bg-[#F5F7FB]"
                      >
                        <FileText className="h-3.5 w-3.5 text-[#1864F2]" />
                        Working Note
                      </button>
                    </td>
                  </tr>
                );
              })}
            </tbody>
          </table>
        </div>
      </div>

      {/* Plain-English Legal Rules Guide */}
      <div className="saas-card p-4 sm:p-6">
        <div className="flex items-center gap-2 border-b border-[#E8EEF5] pb-3">
          <BookOpen className="h-4 w-4 text-[#1864F2]" />
          <h2 className="text-base font-semibold text-[#111827]">
            Plain-English Statutory Rules Guide (
            {taxRegime === "ITA_1961_43BH"
              ? "FY 2025–26 • Sec. 43B(h)"
              : "FY 2026–27+ • Sec. 37(2)(g)"}
            )
          </h2>
        </div>

        <div className="mt-4 grid grid-cols-1 gap-4 md:grid-cols-2">
          <div className="rounded-xl border border-[#E8EEF5] bg-[#F5F7FB] p-4">
            <h3 className="text-xs font-bold text-[#111827]">
              1. The 15-Day &amp; 45-Day Rule (MSMED Act Sec. 15)
            </h3>
            <p className="mt-1.5 text-xs leading-relaxed text-[#4B5563]">
              With a written agreement, payment is due by the agreed date capped at{" "}
              <strong>45 calendar days</strong> from acceptance (Net-60/90 contracts are
              overridden to 45d). With no written agreement, payment is due within{" "}
              <strong>15 days</strong>.
            </p>
          </div>
          <div className="rounded-xl border border-[#E8EEF5] bg-[#F5F7FB] p-4">
            <h3 className="text-xs font-bold text-[#111827]">
              2. Quality Disputes Reset the Clock (Sec. 2(b))
            </h3>
            <p className="mt-1.5 text-xs leading-relaxed text-[#4B5563]">
              A written defect objection raised{" "}
              <strong>within 15 days of physical delivery</strong> pauses deemed
              acceptance until the supplier fixes the defect. Objections raised on Day 16+
              do not pause the statutory clock.
            </p>
          </div>
          <div className="rounded-xl border border-[#E8EEF5] bg-[#F5F7FB] p-4">
            <h3 className="text-xs font-bold text-[#111827]">
              3. Tax Deduction Deferral (Sec. 37(2)(g) / Sec. 43B(h))
            </h3>
            <p className="mt-1.5 text-xs leading-relaxed text-[#4B5563]">
              Overdue Micro &amp; Small Manufacturing/Service payables at March 31 are
              deferred for tax deduction until the year actually paid. Medium enterprises,
              Traders (NIC 45/46/47), and Unregistered suppliers are exempt.
            </p>
          </div>
          <div className="rounded-xl border border-[#E8EEF5] bg-[#F5F7FB] p-4">
            <h3 className="text-xs font-bold text-[#111827]">
              4. 3× RBI Interest &amp; Sec. 23 Non-Deductibility
            </h3>
            <p className="mt-1.5 text-xs leading-relaxed text-[#4B5563]">
              Late payments incur compound interest with monthly rests at{" "}
              <strong>3× the RBI Bank Rate</strong> (currently 6.25% × 3 ={" "}
              <strong>18.75% p.a.</strong> nominal), which is permanently disallowed as a
              tax expense under Sec. 23.
            </p>
          </div>
        </div>
      </div>
    </div>
  );
}
