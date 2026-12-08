"use client";

import { useEffect, useState } from "react";
import {
  AlertCircle,
  CheckCircle2,
  Clock,
  Download,
  ShieldAlert,
  ShieldCheck,
} from "lucide-react";
import { diffDaysIso } from "@/lib/arbitrage";
import { formatInr, formatShortDate } from "@/lib/formatters";
import { formatCompactLakhs } from "@/lib/invoiceStatus";
import type { AllocationCategory, Invoice, InvoiceAllocation } from "@/lib/types";

export type LedgerFilter =
  "all" | "pre_fy_risk" | "overridden" | "disputed" | "exempt_review";

interface InvoiceLedgerTableProps {
  invoices: Invoice[];
  allocations: Record<string, InvoiceAllocation>;
  fyEndDate: string;
  asOfDate: string;
  taxSlabRate: number;
  actionBusy: boolean;
  selectedInvoiceId: string | null;
  onSelectInvoice: (invoice: Invoice) => void;
  onMarkPaidAndVoucher: (invoice: Invoice) => void;
  onQuickResolveDispute: (invoice: Invoice) => void;
  onDownloadAuditNote: (invoice: Invoice) => void;
}

const CATEGORY_STYLES: Record<AllocationCategory, string> = {
  "Pay Now": "bg-blue-50 text-[#1864F2] ring-1 ring-blue-200/70",
  "Unfunded Risk": "bg-red-50 text-red-600 ring-1 ring-red-200/70",
  "Safe to Defer": "bg-emerald-50 text-emerald-700 ring-1 ring-emerald-200/70",
  Exempt: "bg-slate-100 text-slate-600 ring-1 ring-slate-200/80",
  Disputed: "bg-blue-50 text-[#1864F2] ring-1 ring-blue-200/70",
  "Pending Verification": "bg-amber-50 text-amber-700 ring-1 ring-amber-200/70",
  Paid: "bg-emerald-50 text-emerald-700 ring-1 ring-emerald-200/70",
};

function renderUdyamBadge(inv: Invoice) {
  const v = inv.vendor;
  if (!v) return null;

  if (v.supplier_eligibility_status === "Eligible") {
    return (
      <span className="inline-flex items-center gap-1 text-[11px] font-medium text-emerald-700">
        <ShieldCheck className="h-3 w-3" />
        Verified ({v.enterprise_tier} • {v.activity_type})
      </span>
    );
  }
  if (v.supplier_eligibility_status === "Not_Eligible") {
    return (
      <span className="inline-flex items-center gap-1 text-[11px] font-medium text-[#6B7280]">
        <CheckCircle2 className="h-3 w-3" />
        Exempt ({v.enterprise_tier} • {v.activity_type})
      </span>
    );
  }
  if (v.supplier_eligibility_status === "Historical_Status_Review") {
    return (
      <span className="inline-flex items-center gap-1 text-[11px] font-medium text-amber-700">
        <ShieldAlert className="h-3 w-3" />
        Historical Review
      </span>
    );
  }
  return (
    <span className="inline-flex items-center gap-1 text-[11px] font-medium text-amber-700">
      <AlertCircle className="h-3 w-3" />
      {v.udyam_format_valid ? "Format Valid — Unverified" : "Pending Verification"}
    </span>
  );
}

export function InvoiceLedgerTable({
  invoices,
  allocations,
  fyEndDate,
  asOfDate,
  taxSlabRate,
  actionBusy,
  selectedInvoiceId,
  onSelectInvoice,
  onMarkPaidAndVoucher,
  onQuickResolveDispute,
  onDownloadAuditNote,
}: InvoiceLedgerTableProps) {
  const [filter, setFilter] = useState<LedgerFilter>("all");
  const [page, setPage] = useState(1);
  const pageSize = 10;

  const filtered = invoices.filter((inv) => {
    if (filter === "all") return true;
    if (filter === "pre_fy_risk") {
      return (
        inv.status === "Pending" &&
        inv.vendor?.is_43bh_eligible === true &&
        inv.final_statutory_payment_deadline !== null &&
        inv.final_statutory_payment_deadline <= fyEndDate
      );
    }
    if (filter === "overridden") {
      return (
        (inv.has_written_agreement && inv.agreed_credit_days > 45) ||
        !inv.has_written_agreement
      );
    }
    if (filter === "disputed") {
      return inv.status === "Disputed";
    }
    return (
      inv.vendor?.supplier_eligibility_status === "Not_Eligible" ||
      inv.vendor?.supplier_eligibility_status === "Pending_Verification" ||
      inv.vendor?.supplier_eligibility_status === "Historical_Status_Review"
    );
  });

  const totalPages = Math.max(1, Math.ceil(filtered.length / pageSize));
  const safePage = Math.min(page, totalPages);
  const paginated = filtered.slice((safePage - 1) * pageSize, safePage * pageSize);

  useEffect(() => {
    setPage(1);
  }, [filter, invoices.length]);

  const tabs: Array<{ id: LedgerFilter; label: string; count: number }> = [
    { id: "all", label: "All Invoices", count: invoices.length },
    {
      id: "pre_fy_risk",
      label: `Pre-${formatShortDate(fyEndDate)} Risk`,
      count: invoices.filter(
        (i) =>
          i.status === "Pending" &&
          i.vendor?.is_43bh_eligible &&
          i.final_statutory_payment_deadline &&
          i.final_statutory_payment_deadline <= fyEndDate
      ).length,
    },
    {
      id: "overridden",
      label: "Contract Overridden",
      count: invoices.filter(
        (i) =>
          (i.has_written_agreement && i.agreed_credit_days > 45) ||
          !i.has_written_agreement
      ).length,
    },
    {
      id: "disputed",
      label: "Disputed",
      count: invoices.filter((i) => i.status === "Disputed").length,
    },
    {
      id: "exempt_review",
      label: "Exempt / Review",
      count: invoices.filter((i) => i.vendor?.supplier_eligibility_status !== "Eligible")
        .length,
    },
  ];

  return (
    <section className="saas-card min-w-0 overflow-hidden">
      <div className="flex flex-col gap-3 border-b border-[#E8EEF5] px-5 py-4 sm:flex-row sm:items-center sm:justify-between">
        <div>
          <h2 className="text-base font-semibold text-[#111827]">
            All MSME &amp; Vendor Invoices
          </h2>
          <p className="text-xs text-[#6B7280]">
            Click any row for its full legal timeline, or use Actions to settle or
            dispute.
          </p>
        </div>

        <div className="flex flex-wrap gap-1.5">
          {tabs.map((tab) => (
            <button
              key={tab.id}
              type="button"
              onClick={() => setFilter(tab.id)}
              className={`inline-flex cursor-pointer items-center gap-1.5 rounded-full border px-3 py-1 text-xs font-medium transition ${
                filter === tab.id
                  ? "border-[#1864F2] bg-[#1864F2]/10 text-[#1864F2]"
                  : "border-[#E8EEF5] bg-white text-[#6B7280] hover:bg-[#F5F7FB]"
              }`}
            >
              {tab.label}
              <span className="tabular-nums rounded-full bg-white px-1.5 text-[10px] font-semibold">
                {tab.count}
              </span>
            </button>
          ))}
        </div>
      </div>

      {filtered.length === 0 ? (
        <div className="px-6 py-12 text-center text-sm text-[#6B7280]">
          No invoices match your search or selected filter.
        </div>
      ) : (
        <div className="overflow-x-auto overscroll-x-contain">
          <table className="w-full min-w-[840px] border-collapse text-left">
            <thead>
              <tr className="border-b border-[#E8EEF5] bg-[#F5F7FB]/80 text-xs font-semibold text-[#6B7280]">
                <th className="px-5 py-3">#</th>
                <th className="px-4 py-3">Vendor &amp; Udyam</th>
                <th className="px-4 py-3">Accepted</th>
                <th className="px-4 py-3">Legal Due Date</th>
                <th className="px-4 py-3 text-right">Amount</th>
                <th className="px-4 py-3 text-right">Tax Impact</th>
                <th className="px-4 py-3">Status</th>
                <th className="px-4 py-3 text-right">Next Action</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-[#E8EEF5] text-xs">
              {paginated.map((inv) => {
                const alloc = allocations[inv.id];
                const isSelected = inv.id === selectedInvoiceId;
                const isOverridden =
                  (inv.has_written_agreement && inv.agreed_credit_days > 45) ||
                  !inv.has_written_agreement;
                const daysLeft = inv.final_statutory_payment_deadline
                  ? diffDaysIso(asOfDate, inv.final_statutory_payment_deadline)
                  : null;

                return (
                  <tr
                    key={inv.id}
                    onClick={() => onSelectInvoice(inv)}
                    className={`cursor-pointer transition hover:bg-[#F5F7FB]/70 ${
                      isSelected ? "bg-[#1864F2]/[0.04]" : "bg-white"
                    }`}
                  >
                    <td className="whitespace-nowrap px-5 py-3.5 font-mono font-semibold text-[#111827]">
                      {inv.invoice_number}
                    </td>

                    <td className="px-4 py-3.5">
                      <div className="flex items-center gap-1.5">
                        <span className="font-semibold text-[#111827]">
                          {inv.vendor?.name ?? "Unknown Vendor"}
                        </span>
                        {isOverridden && (
                          <span
                            title={
                              inv.rule_applied_note ?? "Sec. 15 statutory cap applied"
                            }
                            className="rounded bg-amber-50 px-1.5 py-0.5 text-[10px] font-semibold text-amber-700"
                          >
                            45d Cap
                          </span>
                        )}
                      </div>
                      <div className="mt-0.5 flex flex-wrap items-center gap-2">
                        {inv.vendor?.udyam_number && (
                          <span className="font-mono text-[11px] text-[#6B7280]">
                            {inv.vendor.udyam_number}
                          </span>
                        )}
                        {renderUdyamBadge(inv)}
                      </div>
                    </td>

                    <td className="whitespace-nowrap px-4 py-3.5 text-[#6B7280]">
                      {inv.acceptance_date
                        ? formatShortDate(inv.acceptance_date)
                        : "Paused"}
                    </td>

                    <td className="whitespace-nowrap px-4 py-3.5">
                      {inv.final_statutory_payment_deadline ? (
                        <div>
                          <div className="font-semibold text-[#111827]">
                            {formatShortDate(inv.final_statutory_payment_deadline)}
                          </div>
                          {inv.status === "Pending" && daysLeft !== null && (
                            <div
                              className={`tabular-nums mt-0.5 inline-flex items-center gap-1 text-[11px] font-medium ${
                                daysLeft < 0
                                  ? "text-red-600"
                                  : daysLeft <= 7
                                    ? "text-amber-600"
                                    : "text-[#6B7280]"
                              }`}
                            >
                              <Clock className="h-3 w-3" />
                              {daysLeft < 0
                                ? `${Math.abs(daysLeft)}d overdue`
                                : `${daysLeft}d left`}
                            </div>
                          )}
                        </div>
                      ) : (
                        <span className="font-medium text-[#1864F2]">
                          Pending Defect Fix
                        </span>
                      )}
                    </td>

                    <td className="tabular-nums whitespace-nowrap px-4 py-3.5 text-right font-semibold text-[#111827]">
                      {formatInr(Number(inv.amount))}
                    </td>

                    <td className="tabular-nums whitespace-nowrap px-4 py-3.5 text-right font-semibold text-[#111827]">
                      {alloc && alloc.estimatedTaxImpact > 0
                        ? formatInr(alloc.estimatedTaxImpact)
                        : "—"}
                    </td>

                    <td className="whitespace-nowrap px-4 py-3.5">
                      {alloc && (
                        <span
                          className={`inline-flex items-center rounded-full px-2.5 py-0.5 text-[11px] font-semibold ${
                            CATEGORY_STYLES[alloc.category]
                          }`}
                        >
                          {alloc.category}
                        </span>
                      )}
                    </td>

                    <td
                      className="whitespace-nowrap px-4 py-3.5 text-right"
                      onClick={(e) => e.stopPropagation()}
                    >
                      {inv.status === "Paid" ? (
                        <button
                          type="button"
                          onClick={() => onDownloadAuditNote(inv)}
                          className="inline-flex cursor-pointer items-center gap-1 rounded-lg border border-[#E8EEF5] bg-white px-2.5 py-1 text-[11px] font-semibold text-emerald-700 hover:bg-emerald-50"
                        >
                          <Download className="h-3 w-3" />
                          Voucher
                        </button>
                      ) : inv.status === "Disputed" ? (
                        <button
                          type="button"
                          disabled={actionBusy}
                          onClick={() => onQuickResolveDispute(inv)}
                          className="cursor-pointer rounded-lg bg-blue-50 px-3 py-1.5 text-[11px] font-semibold text-[#1864F2] transition hover:bg-blue-100 disabled:opacity-50"
                        >
                          Mark Fixed
                        </button>
                      ) : inv.vendor?.supplier_eligibility_status === "Not_Eligible" ? (
                        <span className="text-[11px] font-medium text-[#6B7280]">
                          No Rush
                        </span>
                      ) : (
                        <button
                          type="button"
                          disabled={actionBusy}
                          onClick={() => onMarkPaidAndVoucher(inv)}
                          className="cursor-pointer rounded-lg bg-[#1864F2] px-3 py-1.5 text-[11px] font-semibold text-white shadow-xs transition hover:bg-[#1557D0] disabled:opacity-50"
                        >
                          Pay &amp; Save{" "}
                          {formatCompactLakhs(
                            Math.round(Number(inv.amount) * (taxSlabRate / 100))
                          )}
                        </button>
                      )}
                    </td>
                  </tr>
                );
              })}
            </tbody>
          </table>
          {totalPages > 1 && (
            <div className="flex flex-wrap items-center justify-between gap-2 border-t border-[#E8EEF5] bg-[#F5F7FB]/50 px-4 py-3 text-xs text-[#6B7280] sm:px-5">
              <span className="tabular-nums">
                Showing {(safePage - 1) * pageSize + 1}–
                {Math.min(safePage * pageSize, filtered.length)} of {filtered.length}{" "}
                invoices
              </span>
              <div className="flex items-center gap-2">
                <button
                  type="button"
                  disabled={safePage <= 1}
                  onClick={() => setPage((p) => Math.max(1, p - 1))}
                  className="cursor-pointer rounded-lg border border-[#E8EEF5] bg-white px-3 py-1 font-medium text-[#111827] hover:bg-[#F5F7FB] disabled:cursor-not-allowed disabled:opacity-50"
                >
                  Previous
                </button>
                <span className="tabular-nums font-medium text-[#111827]">
                  Page {safePage} / {totalPages}
                </span>
                <button
                  type="button"
                  disabled={safePage >= totalPages}
                  onClick={() => setPage((p) => Math.min(totalPages, p + 1))}
                  className="cursor-pointer rounded-lg border border-[#E8EEF5] bg-white px-3 py-1 font-medium text-[#111827] hover:bg-[#F5F7FB] disabled:cursor-not-allowed disabled:opacity-50"
                >
                  Next
                </button>
              </div>
            </div>
          )}
        </div>
      )}
    </section>
  );
}
