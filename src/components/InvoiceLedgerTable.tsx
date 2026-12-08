"use client";

import { useState } from "react";
import { AlertCircle, CheckCircle2, ChevronRight, Clock, ShieldAlert, ShieldCheck } from "lucide-react";
import { diffDaysIso } from "@/lib/arbitrage";
import { formatInr, formatShortDate } from "@/lib/formatters";
import type { AllocationCategory, Invoice, InvoiceAllocation } from "@/lib/types";

export type LedgerFilter =
  | "all"
  | "pre_fy_risk"
  | "overridden"
  | "disputed"
  | "exempt_review";

interface InvoiceLedgerTableProps {
  invoices: Invoice[];
  allocations: Record<string, InvoiceAllocation>;
  fyEndDate: string;
  asOfDate: string;
  selectedInvoiceId: string | null;
  onSelectInvoice: (invoice: Invoice) => void;
}

const CATEGORY_STYLES: Record<AllocationCategory, string> = {
  "Pay Now": "border-[#635BFF]/30 bg-[#635BFF]/10 text-[#635BFF]",
  "Unfunded Risk": "border-red-200 bg-red-50 text-[#DF1B41]",
  "Safe to Defer": "border-emerald-200 bg-emerald-50 text-emerald-700",
  Exempt: "border-[#E3E8EE] bg-[#F6F9FC] text-[#425466]",
  Disputed: "border-amber-200 bg-amber-50 text-amber-800",
  "Pending Verification": "border-amber-200 bg-amber-50 text-amber-800",
  Paid: "border-emerald-200 bg-emerald-50 text-emerald-700",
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
      <span className="inline-flex items-center gap-1 text-[11px] font-medium text-[#697386]">
        <CheckCircle2 className="h-3 w-3" />
        Exempt ({v.enterprise_tier} • {v.activity_type})
      </span>
    );
  }
  if (v.supplier_eligibility_status === "Historical_Status_Review") {
    return (
      <span className="inline-flex items-center gap-1 text-[11px] font-medium text-amber-700">
        <ShieldAlert className="h-3 w-3" />
        Historical Status Review
      </span>
    );
  }
  return (
    <span className="inline-flex items-center gap-1 text-[11px] font-medium text-amber-700">
      <AlertCircle className="h-3 w-3" />
      {v.udyam_format_valid ? "Format Valid — Unverified" : "Udyam Pending Verification"}
    </span>
  );
}

export function InvoiceLedgerTable({
  invoices,
  allocations,
  fyEndDate,
  asOfDate,
  selectedInvoiceId,
  onSelectInvoice,
}: InvoiceLedgerTableProps) {
  const [filter, setFilter] = useState<LedgerFilter>("all");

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
        (i) => (i.has_written_agreement && i.agreed_credit_days > 45) || !i.has_written_agreement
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
      count: invoices.filter(
        (i) => i.vendor?.supplier_eligibility_status !== "Eligible"
      ).length,
    },
  ];

  return (
    <section className="stripe-card overflow-hidden">
      <div className="flex flex-col gap-3 border-b border-[#E3E8EE] px-5 py-4 sm:flex-row sm:items-center sm:justify-between">
        <div>
          <h2 className="text-base font-semibold text-[#0A2540]">
            Statutory Payables Ledger
          </h2>
          <p className="text-xs text-[#697386]">
            Click any row to inspect the Sec. 2(b) / Sec. 15 Legal State Machine, log/resolve defect objections, or settle invoices.
          </p>
        </div>

        <div className="flex flex-wrap gap-1.5">
          {tabs.map((tab) => (
            <button
              key={tab.id}
              type="button"
              onClick={() => setFilter(tab.id)}
              className={`inline-flex cursor-pointer items-center gap-1.5 rounded-full border px-2.5 py-1 text-xs font-medium transition ${
                filter === tab.id
                  ? "border-[#635BFF] bg-[#635BFF]/10 text-[#635BFF]"
                  : "border-[#E3E8EE] bg-white text-[#425466] hover:bg-[#F6F9FC]"
              }`}
            >
              {tab.label}
              <span className="tabular-nums rounded-full bg-white/80 px-1.5 py-0.2 text-[10px] font-semibold">
                {tab.count}
              </span>
            </button>
          ))}
        </div>
      </div>

      {filtered.length === 0 ? (
        <div className="px-6 py-12 text-center text-sm text-[#697386]">
          No invoices match the selected filter.
        </div>
      ) : (
        <div className="overflow-x-auto">
          <table className="w-full min-w-[860px] border-collapse text-left">
            <thead>
              <tr className="border-b border-[#E3E8EE] bg-[#F6F9FC] text-[11px] font-semibold uppercase tracking-wider text-[#697386]">
                <th className="px-5 py-3">Vendor & Udyam</th>
                <th className="px-4 py-3">Invoice #</th>
                <th className="px-4 py-3 text-right">Amount</th>
                <th className="px-4 py-3">Sec. 15 Rule Applied</th>
                <th className="px-4 py-3">Statutory Deadline</th>
                <th className="px-4 py-3 text-right">Est. Tax Impact</th>
                <th className="px-4 py-3">Decision</th>
                <th className="px-3 py-3" />
              </tr>
            </thead>
            <tbody className="divide-y divide-[#E3E8EE] text-sm">
              {filtered.map((inv) => {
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
                    className={`cursor-pointer transition hover:bg-[#F8FAFC] ${
                      isSelected ? "bg-[#635BFF]/[0.04]" : "bg-white"
                    }`}
                  >
                    <td className="px-5 py-3.5">
                      <div className="font-medium text-[#0A2540]">
                        {inv.vendor?.name ?? "Unknown Vendor"}
                      </div>
                      <div className="mt-0.5 flex flex-wrap items-center gap-2">
                        {inv.vendor?.udyam_number && (
                          <span className="font-mono text-[11px] text-[#697386]">
                            {inv.vendor.udyam_number}
                          </span>
                        )}
                        {renderUdyamBadge(inv)}
                      </div>
                    </td>

                    <td className="px-4 py-3.5 font-mono text-xs font-medium text-[#0A2540]">
                      {inv.invoice_number}
                    </td>

                    <td className="tabular-nums px-4 py-3.5 text-right font-medium text-[#0A2540]">
                      {formatInr(Number(inv.amount))}
                    </td>

                    <td className="px-4 py-3.5">
                      <span
                        className={`inline-flex items-center rounded px-2 py-0.5 text-xs font-medium ${
                          isOverridden
                            ? "bg-amber-50 text-amber-800 ring-1 ring-amber-200"
                            : "bg-[#F6F9FC] text-[#425466]"
                        }`}
                      >
                        {inv.rule_applied_note ?? "Pending Calculation"}
                      </span>
                    </td>

                    <td className="px-4 py-3.5">
                      {inv.final_statutory_payment_deadline ? (
                        <div>
                          <div className="font-mono text-xs font-medium text-[#0A2540]">
                            {formatShortDate(inv.final_statutory_payment_deadline)}
                          </div>
                          {inv.status === "Pending" && daysLeft !== null && (
                            <div
                              className={`tabular-nums mt-0.5 inline-flex items-center gap-1 text-[11px] font-medium ${
                                daysLeft < 0
                                  ? "text-[#DF1B41]"
                                  : daysLeft <= 7
                                    ? "text-amber-700"
                                    : "text-[#697386]"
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
                        <span className="text-xs font-medium text-amber-700">
                          Paused (Sec. 2(b) Dispute)
                        </span>
                      )}
                    </td>

                    <td className="tabular-nums px-4 py-3.5 text-right text-xs font-semibold text-[#0A2540]">
                      {alloc && alloc.estimatedTaxImpact > 0
                        ? formatInr(alloc.estimatedTaxImpact)
                        : "—"}
                    </td>

                    <td className="px-4 py-3.5">
                      {alloc && (
                        <span
                          className={`inline-flex items-center rounded-full border px-2.5 py-0.5 text-xs font-semibold ${
                            CATEGORY_STYLES[alloc.category]
                          }`}
                        >
                          {alloc.category}
                        </span>
                      )}
                    </td>

                    <td className="px-3 py-3.5 text-right text-[#697386]">
                      <ChevronRight className="h-4 w-4" />
                    </td>
                  </tr>
                );
              })}
            </tbody>
          </table>
        </div>
      )}
    </section>
  );
}
