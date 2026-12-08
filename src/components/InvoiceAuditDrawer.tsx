"use client";

import { useState } from "react";
import {
  AlertTriangle,
  CheckCircle2,
  Clock,
  FileText,
  ShieldCheck,
  X,
} from "lucide-react";
import { addDaysIso } from "@/lib/arbitrage";
import { formatInr, formatShortDate } from "@/lib/formatters";
import type { Invoice, InvoiceAllocation, TaxRegime } from "@/lib/types";

interface InvoiceAuditDrawerProps {
  invoice: Invoice | null;
  allocation: InvoiceAllocation | undefined;
  taxRegime: TaxRegime;
  fyEndDate: string;
  asOfDate: string;
  isBusy: boolean;
  onClose: () => void;
  onLogObjection: (
    invoice: Invoice,
    objectionDate: string,
    reason: string
  ) => Promise<void>;
  onResolveObjection: (invoice: Invoice, resolvedDate: string) => Promise<void>;
  onMarkSettled: (invoice: Invoice, paidDate: string) => Promise<void>;
  onVerifyVendor: (invoice: Invoice) => Promise<void>;
  onDownloadAuditNote: (invoice: Invoice) => void;
}

export function InvoiceAuditDrawer({
  invoice,
  allocation,
  taxRegime,
  fyEndDate,
  asOfDate,
  isBusy,
  onClose,
  onLogObjection,
  onResolveObjection,
  onMarkSettled,
  onVerifyVendor,
  onDownloadAuditNote,
}: InvoiceAuditDrawerProps) {
  const [objectionDate, setObjectionDate] = useState("");
  const [objectionReason, setObjectionReason] = useState("");
  const [resolvedDate, setResolvedDate] = useState(asOfDate);
  const [paidDate, setPaidDate] = useState(asOfDate);
  const [localError, setLocalError] = useState<string | null>(null);

  if (!invoice) return null;

  const maxObjectionDate = addDaysIso(invoice.delivery_date, 15);
  const openObjection = invoice.defect_objections?.find((o) => !o.resolved_date);

  const handleObjectionSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setLocalError(null);
    const dt = objectionDate || invoice.delivery_date;
    if (!objectionReason.trim()) {
      setLocalError("Please enter a written defect objection reason.");
      return;
    }
    try {
      await onLogObjection(invoice, dt, objectionReason.trim());
      setObjectionReason("");
      setObjectionDate("");
    } catch (err) {
      setLocalError(err instanceof Error ? err.message : "Failed to log objection.");
    }
  };

  const handleResolve = async () => {
    setLocalError(null);
    try {
      await onResolveObjection(invoice, resolvedDate);
    } catch (err) {
      setLocalError(err instanceof Error ? err.message : "Failed to resolve objection.");
    }
  };

  const handleSettle = async () => {
    setLocalError(null);
    try {
      await onMarkSettled(invoice, paidDate);
    } catch (err) {
      setLocalError(err instanceof Error ? err.message : "Failed to settle invoice.");
    }
  };

  const timelineSteps = [
    {
      label: "1. Physical Delivery / Service Rendered",
      value: formatShortDate(invoice.delivery_date),
      detail: `15-day Sec. 2(b) written objection window closes on ${formatShortDate(maxObjectionDate)}.`,
      tone: "neutral",
    },
    {
      label: "2. Written Defect Objection (Sec. 2(b))",
      value: invoice.written_objection_date
        ? formatShortDate(invoice.written_objection_date)
        : "None raised within 15 days",
      detail: invoice.written_objection_date
        ? invoice.objection_resolution_date
          ? `Resolved on ${formatShortDate(invoice.objection_resolution_date)} — supplier removal date sets acceptance.`
          : "Clock paused until supplier removes defect."
        : `Deemed acceptance applies on delivery date (${formatShortDate(invoice.deemed_acceptance_date)}).`,
      tone:
        invoice.written_objection_date && !invoice.objection_resolution_date
          ? "warn"
          : "neutral",
    },
    {
      label: "3. Acceptance Date & Statutory Appointed Day",
      value: invoice.acceptance_date
        ? `${formatShortDate(invoice.acceptance_date)} → Appointed Day ${formatShortDate(invoice.statutory_appointed_day)}`
        : "Pending Defect Removal",
      detail:
        "Sec. 2(b): Appointed day is the day immediately following 15 days from acceptance.",
      tone: "neutral",
    },
    {
      label: "4. Sec. 15 Payment Deadline & Interest Start",
      value: invoice.final_statutory_payment_deadline
        ? `${formatShortDate(invoice.final_statutory_payment_deadline)} (Interest: ${formatShortDate(invoice.interest_commencement_date)})`
        : "Pending Defect Removal",
      detail: invoice.rule_applied_note ?? "Awaiting acceptance date",
      tone: "accent",
    },
    {
      label: `5. ${taxRegime === "ITA_1961_43BH" ? "Sec. 43B(h)" : "Sec. 37(2)(g)"} Year-End Cutoff (${formatShortDate(fyEndDate)})`,
      value: allocation?.category ?? invoice.status,
      detail: allocation?.reason ?? "",
      tone:
        allocation?.category === "Unfunded Risk"
          ? "danger"
          : allocation?.category === "Pay Now" || allocation?.category === "Safe to Defer"
            ? "ok"
            : "neutral",
    },
  ];

  return (
    <div
      role="dialog"
      aria-modal="true"
      aria-label="Invoice Legal Audit Inspector"
      className="fixed inset-0 z-50 flex justify-end bg-[#0A2540]/35 backdrop-blur-[1px]"
    >
      <div className="flex h-full w-full max-w-xl flex-col bg-white shadow-2xl">
        <div className="flex items-start justify-between gap-2 border-b border-[#E3E8EE] px-4 py-3.5 sm:px-6 sm:py-4">
          <div className="min-w-0">
            <div className="flex items-center gap-2">
              <span className="font-mono text-xs font-semibold text-[#635BFF]">
                {invoice.invoice_number}
              </span>
              <span className="rounded bg-[#F6F9FC] px-2 py-0.5 text-[11px] font-medium text-[#425466]">
                {invoice.status}
              </span>
            </div>
            <h3 className="mt-1 text-lg font-semibold text-[#0A2540]">
              {invoice.vendor?.name}
            </h3>
            <p className="tabular-nums text-sm font-medium text-[#425466]">
              Principal: {formatInr(Number(invoice.amount))} •{" "}
              <span className="font-mono text-xs">
                {invoice.vendor?.udyam_number ?? "No Udyam"}
              </span>
            </p>
          </div>
          <button
            type="button"
            onClick={onClose}
            aria-label="Close audit drawer"
            className="cursor-pointer rounded-md p-1.5 text-[#697386] hover:bg-[#F6F9FC] hover:text-[#0A2540]"
          >
            <X className="h-5 w-5" />
          </button>
        </div>

        <div className="flex-1 space-y-6 overflow-y-auto px-4 py-4 sm:px-6 sm:py-5">
          {localError && (
            <div className="flex items-start gap-2 rounded-md border border-red-200 bg-red-50 p-3 text-xs text-[#DF1B41]">
              <AlertTriangle className="mt-0.5 h-4 w-4 shrink-0" />
              <span>{localError}</span>
            </div>
          )}

          {/* Vendor Eligibility Banner */}
          {invoice.vendor &&
            invoice.vendor.supplier_eligibility_status === "Pending_Verification" && (
              <div className="rounded-lg border border-amber-200 bg-amber-50 p-4">
                <div className="flex items-start justify-between gap-3">
                  <div>
                    <h4 className="text-xs font-semibold text-amber-900">
                      Supplier Udyam Verification Pending
                    </h4>
                    <p className="mt-1 text-xs text-amber-800">
                      {invoice.vendor.eligibility_reason}
                    </p>
                  </div>
                  {invoice.vendor.udyam_format_valid &&
                    (invoice.vendor.enterprise_tier === "Micro" ||
                      invoice.vendor.enterprise_tier === "Small") &&
                    (invoice.vendor.activity_type === "Manufacturing" ||
                      invoice.vendor.activity_type === "Service") && (
                      <button
                        type="button"
                        disabled={isBusy}
                        onClick={() => onVerifyVendor(invoice)}
                        className="shrink-0 cursor-pointer rounded-md bg-amber-900 px-2.5 py-1.5 text-xs font-semibold text-white hover:bg-amber-800 disabled:opacity-50"
                      >
                        Confirm Udyam Verified
                      </button>
                    )}
                </div>
              </div>
            )}

          {/* Legal State Machine Timeline */}
          <div>
            <h4 className="mb-3 text-xs font-semibold uppercase tracking-wider text-[#697386]">
              Legal State Machine Timeline
            </h4>
            <div className="space-y-4 border-l-2 border-[#E3E8EE] pl-4">
              {timelineSteps.map((step) => (
                <div key={step.label} className="relative">
                  <span
                    className={`absolute -left-[21px] top-1 h-2.5 w-2.5 rounded-full ring-4 ring-white ${
                      step.tone === "danger"
                        ? "bg-[#DF1B41]"
                        : step.tone === "warn"
                          ? "bg-[#D97706]"
                          : step.tone === "ok"
                            ? "bg-[#0E9F6E]"
                            : step.tone === "accent"
                              ? "bg-[#635BFF]"
                              : "bg-[#94A3B8]"
                    }`}
                  />
                  <div className="text-xs font-semibold text-[#0A2540]">{step.label}</div>
                  <div className="mt-0.5 font-mono text-xs font-medium text-[#635BFF]">
                    {step.value}
                  </div>
                  <p className="mt-0.5 text-xs text-[#425466]">{step.detail}</p>
                </div>
              ))}
            </div>
          </div>

          {/* Sec. 16 Interest Split */}
          {allocation && (
            <div className="rounded-lg border border-[#E3E8EE] bg-[#F6F9FC] p-4">
              <div className="flex flex-wrap items-center justify-between gap-2">
                <h4 className="text-xs font-semibold text-[#0A2540]">
                  Sec. 16 Compound Interest Estimate (Monthly Rests)
                </h4>
                <span className="font-mono text-xs font-semibold text-[#0A2540]">
                  {allocation.interest.nominalAnnualRatePercent.toFixed(2)}% nominal (
                  {allocation.interest.effectiveAnnualizedRatePercent.toFixed(2)}% eff.)
                </span>
              </div>
              <div className="mt-3 grid grid-cols-1 gap-3 text-xs sm:grid-cols-2">
                <div className="rounded border border-[#E3E8EE] bg-white p-2.5">
                  <div className="text-[#697386]">Actual Accrued (to As-Of)</div>
                  <div className="tabular-nums mt-1 font-mono text-sm font-semibold text-[#0A2540]">
                    {formatInr(allocation.interest.actualAccruedInterest)}
                  </div>
                </div>
                <div className="rounded border border-[#E3E8EE] bg-white p-2.5">
                  <div className="text-[#697386]">Projected (+30d Estimate)</div>
                  <div className="tabular-nums mt-1 font-mono text-sm font-semibold text-[#D97706]">
                    {formatInr(allocation.interest.projectedInterest)}
                  </div>
                </div>
              </div>
              <p className="mt-2 text-[11px] text-[#697386]">
                Disallowed for income-tax deduction under Sec. 23, MSMED Act. Estimate
                only; final adjudication rests with MSEFC.
              </p>
            </div>
          )}

          {/* Defect Objection / Resolution Workflow */}
          {invoice.status !== "Paid" && (
            <div className="rounded-lg border border-[#E3E8EE] p-4">
              <h4 className="flex items-center gap-1.5 text-xs font-semibold text-[#0A2540]">
                <Clock className="h-3.5 w-3.5 text-[#635BFF]" />
                Sec. 2(b) Written Defect Objection Workflow
              </h4>

              {invoice.status === "Disputed" ? (
                <div className="mt-3 space-y-3">
                  <div className="rounded-md bg-amber-50 p-3 text-xs text-amber-900">
                    <div className="font-semibold">
                      Objection logged on{" "}
                      {formatShortDate(invoice.written_objection_date)}
                    </div>
                    {openObjection && (
                      <p className="mt-1 text-amber-800">{openObjection.reason}</p>
                    )}
                  </div>
                  <div className="flex flex-wrap items-end gap-2">
                    <div className="w-full sm:w-auto">
                      <label className="block text-[11px] font-medium text-[#425466]">
                        Supplier Defect Resolution Date
                      </label>
                      <input
                        type="date"
                        value={resolvedDate}
                        min={invoice.written_objection_date ?? invoice.delivery_date}
                        onChange={(e) => setResolvedDate(e.target.value)}
                        className="mt-1 w-full rounded-md border border-[#E3E8EE] px-2.5 py-1.5 font-mono text-xs text-[#0A2540] sm:w-auto"
                      />
                    </div>
                    <button
                      type="button"
                      disabled={isBusy}
                      onClick={handleResolve}
                      className="w-full cursor-pointer rounded-md bg-[#635BFF] px-3 py-1.5 text-xs font-semibold text-white hover:bg-[#5248E5] disabled:opacity-50 sm:w-auto"
                    >
                      {isBusy ? "Updating..." : "Mark Defect Resolved"}
                    </button>
                  </div>
                </div>
              ) : (
                <form onSubmit={handleObjectionSubmit} className="mt-3 space-y-3">
                  <p className="text-[11px] text-[#697386]">
                    Must be logged within 15 days of delivery (
                    {formatShortDate(invoice.delivery_date)} to{" "}
                    {formatShortDate(maxObjectionDate)}). Postgres trigger enforces Sec.
                    2(b) and rejects later objections.
                  </p>
                  <div className="grid grid-cols-1 gap-2 sm:grid-cols-2">
                    <div>
                      <label className="block text-[11px] font-medium text-[#425466]">
                        Written Objection Date
                      </label>
                      <input
                        type="date"
                        value={objectionDate || invoice.delivery_date}
                        onChange={(e) => setObjectionDate(e.target.value)}
                        className="mt-1 w-full rounded-md border border-[#E3E8EE] px-2.5 py-1.5 font-mono text-xs text-[#0A2540]"
                      />
                    </div>
                    <div>
                      <label className="block text-[11px] font-medium text-[#425466]">
                        Reason / Rejection Note
                      </label>
                      <input
                        type="text"
                        placeholder="e.g. Dimensional defect on Lot #4"
                        value={objectionReason}
                        onChange={(e) => setObjectionReason(e.target.value)}
                        className="mt-1 w-full rounded-md border border-[#E3E8EE] px-2.5 py-1.5 text-xs text-[#0A2540]"
                      />
                    </div>
                  </div>
                  <button
                    type="submit"
                    disabled={isBusy}
                    className="cursor-pointer rounded-md border border-[#E3E8EE] bg-white px-3 py-1.5 text-xs font-semibold text-[#0A2540] hover:bg-[#F6F9FC] disabled:opacity-50"
                  >
                    Log Written Defect Objection
                  </button>
                </form>
              )}
            </div>
          )}

          {/* Mark Settled + Form 3CD Audit Note */}
          <div className="flex flex-col gap-3 rounded-lg border border-[#E3E8EE] bg-[#F6F9FC]/60 p-4">
            {invoice.status !== "Paid" ? (
              <div className="flex flex-wrap items-end justify-between gap-3">
                <div className="w-full sm:w-auto">
                  <label className="block text-[11px] font-medium text-[#425466]">
                    Actual Payment Date
                  </label>
                  <input
                    type="date"
                    value={paidDate}
                    onChange={(e) => setPaidDate(e.target.value)}
                    className="mt-1 w-full rounded-md border border-[#E3E8EE] bg-white px-2.5 py-1.5 font-mono text-xs text-[#0A2540] sm:w-auto"
                  />
                </div>
                <button
                  type="button"
                  disabled={isBusy}
                  onClick={handleSettle}
                  className="inline-flex w-full cursor-pointer items-center justify-center gap-1.5 rounded-md bg-emerald-600 px-3.5 py-2 text-xs font-semibold text-white hover:bg-emerald-700 disabled:opacity-50 sm:w-auto"
                >
                  <CheckCircle2 className="h-3.5 w-3.5" />
                  Mark Invoice Settled
                </button>
              </div>
            ) : (
              <div className="flex items-center gap-2 text-xs font-semibold text-emerald-700">
                <ShieldCheck className="h-4 w-4" />
                Settled on {formatShortDate(invoice.paid_date)}
              </div>
            )}

            <button
              type="button"
              onClick={() => onDownloadAuditNote(invoice)}
              className="inline-flex w-full cursor-pointer items-center justify-center gap-1.5 rounded-md border border-[#E3E8EE] bg-white px-3 py-2 text-xs font-semibold text-[#0A2540] hover:bg-[#F6F9FC]"
            >
              <FileText className="h-3.5 w-3.5 text-[#635BFF]" />
              Download Form 3CD Clause 22 &amp; Settlement Voucher (Draft)
            </button>
          </div>
        </div>
      </div>
    </div>
  );
}
