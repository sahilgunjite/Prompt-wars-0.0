"use client";

import { useState } from "react";
import { Bell, CheckCircle2, Mail, Send, X } from "lucide-react";
import { diffDaysIso } from "@/lib/arbitrage";
import { formatInr, formatShortDate } from "@/lib/formatters";
import type { Invoice } from "@/lib/types";

interface AlertPreviewModalProps {
  isOpen: boolean;
  invoices: Invoice[];
  asOfDate: string;
  taxSlabRate: number;
  isSandboxActive: boolean;
  onClose: () => void;
  onTriggerAlerts: (recipientOverride?: string) => Promise<{
    recipient: string;
    sentCount: number;
    skippedCount: number;
    failedCount: number;
    sent: Array<{ invoiceNumber: string; tier: string }>;
    failed: Array<{ invoiceNumber: string; error: string }>;
  }>;
}

export function AlertPreviewModal({
  isOpen,
  invoices,
  asOfDate,
  taxSlabRate,
  isSandboxActive,
  onClose,
  onTriggerAlerts,
}: AlertPreviewModalProps) {
  const [recipientEmail, setRecipientEmail] = useState("");
  const [sending, setSending] = useState(false);
  const [result, setResult] = useState<{
    recipient: string;
    sentCount: number;
    skippedCount: number;
    failedCount: number;
    sent: Array<{ invoiceNumber: string; tier: string }>;
    failed: Array<{ invoiceNumber: string; error: string }>;
  } | null>(null);
  const [errorMsg, setErrorMsg] = useState<string | null>(null);

  if (!isOpen) return null;

  const eligiblePending = invoices
    .filter(
      (i) =>
        i.status === "Pending" &&
        i.vendor?.is_43bh_eligible &&
        i.final_statutory_payment_deadline
    )
    .map((inv) => {
      const daysLeft = diffDaysIso(asOfDate, inv.final_statutory_payment_deadline!);
      const tier =
        daysLeft <= 5 && !inv.alert_5d_sent
          ? "5-Day Critical"
          : daysLeft > 5 && daysLeft <= 15 && !inv.alert_15d_sent
            ? "15-Day Warning"
            : null;
      return { inv, daysLeft, tier };
    })
    .filter((row) => row.daysLeft <= 15);

  const handleSend = async () => {
    setSending(true);
    setErrorMsg(null);
    setResult(null);
    try {
      const res = await onTriggerAlerts(recipientEmail.trim() || undefined);
      setResult(res);
    } catch (err) {
      setErrorMsg(err instanceof Error ? err.message : "Alert dispatch failed.");
    } finally {
      setSending(false);
    }
  };

  return (
    <div
      role="dialog"
      aria-modal="true"
      aria-label="Brevo Alert Check"
      className="fixed inset-0 z-50 flex items-center justify-center bg-[#0A2540]/40 p-4 backdrop-blur-[1px]"
    >
      <div className="flex max-h-[90vh] w-full max-w-xl flex-col overflow-hidden rounded-xl border border-[#E3E8EE] bg-white shadow-2xl">
        <div className="flex shrink-0 items-center justify-between gap-2 border-b border-[#E3E8EE] px-4 py-3.5 sm:px-6 sm:py-4">
          <div className="flex items-center gap-2">
            <Bell className="h-4 w-4 text-[#635BFF]" />
            <h3 className="text-base font-semibold text-[#0A2540]">
              Idempotent Brevo 15-Day & 5-Day Alert Check
            </h3>
          </div>
          <button
            type="button"
            onClick={onClose}
            aria-label="Close alerts modal"
            className="cursor-pointer rounded-md p-1 text-[#697386] hover:bg-[#F6F9FC]"
          >
            <X className="h-5 w-5" />
          </button>
        </div>

        <div className="flex-1 space-y-4 overflow-y-auto px-4 py-4 sm:px-6 sm:py-5">
          <p className="text-xs text-[#425466]">
            Evaluates eligible pending invoices against As-Of date{" "}
            <span className="font-mono font-semibold text-[#0A2540]">{asOfDate}</span>.
            Uses atomic claim locks in Supabase so concurrent or repeat checks never send
            duplicate emails.
          </p>

          <div className="divide-y divide-[#E3E8EE] rounded-lg border border-[#E3E8EE]">
            {eligiblePending.length === 0 ? (
              <div className="p-4 text-center text-xs text-[#697386]">
                No eligible pending invoices fall within the 15-day window as of{" "}
                {asOfDate}.
              </div>
            ) : (
              eligiblePending.map(({ inv, daysLeft, tier }) => (
                <div
                  key={inv.id}
                  className="flex flex-wrap items-center justify-between gap-2 px-4 py-3 text-xs sm:flex-nowrap sm:gap-3"
                >
                  <div>
                    <div className="font-semibold text-[#0A2540]">
                      {inv.vendor?.name} ({inv.invoice_number})
                    </div>
                    <div className="text-[#697386]">
                      Due {formatShortDate(inv.final_statutory_payment_deadline)} (
                      {daysLeft}d) • Est. Tax Impact:{" "}
                      {formatInr(Number(inv.amount) * (taxSlabRate / 100))}
                    </div>
                  </div>
                  <span
                    className={`rounded-full px-2.5 py-0.5 text-[11px] font-semibold ${
                      tier === "5-Day Critical"
                        ? "bg-red-50 text-[#DF1B41]"
                        : tier === "15-Day Warning"
                          ? "bg-amber-50 text-amber-800"
                          : "bg-emerald-50 text-emerald-700"
                    }`}
                  >
                    {tier ?? "Already Sent"}
                  </span>
                </div>
              ))
            )}
          </div>

          {isSandboxActive && (
            <div>
              <label className="flex items-center gap-1.5 text-xs font-medium text-[#425466]">
                <Mail className="h-3.5 w-3.5" />
                Optional Sandbox Test Recipient Email (leave blank for server default)
              </label>
              <input
                type="email"
                placeholder="cfo@company.example"
                value={recipientEmail}
                onChange={(e) => setRecipientEmail(e.target.value)}
                className="mt-1 w-full rounded-md border border-[#E3E8EE] px-3 py-1.5 text-xs text-[#0A2540]"
              />
            </div>
          )}

          {errorMsg && (
            <div className="rounded-md border border-red-200 bg-red-50 p-3 text-xs text-[#DF1B41]">
              {errorMsg}
            </div>
          )}

          {result && (
            <div className="rounded-md border border-emerald-200 bg-emerald-50 p-3 text-xs text-emerald-900">
              <div className="flex items-center gap-1.5 font-semibold">
                <CheckCircle2 className="h-4 w-4 text-emerald-600" />
                Sent {result.sentCount} alert(s) to {result.recipient} • Skipped{" "}
                {result.skippedCount} • Failed {result.failedCount}
              </div>
              {result.sent.length > 0 && (
                <div className="mt-1 text-[11px]">
                  Dispatched:{" "}
                  {result.sent.map((s) => `${s.invoiceNumber} (${s.tier})`).join(", ")}
                </div>
              )}
              {result.failed.length > 0 && (
                <div className="mt-1 text-[11px] text-[#DF1B41]">
                  {result.failed.map((f) => `${f.invoiceNumber}: ${f.error}`).join("; ")}
                </div>
              )}
            </div>
          )}

          <div className="flex flex-wrap justify-end gap-2 pt-2">
            <button
              type="button"
              onClick={onClose}
              className="cursor-pointer rounded-md border border-[#E3E8EE] bg-white px-4 py-2 text-xs font-medium text-[#425466] hover:bg-[#F6F9FC]"
            >
              Close
            </button>
            <button
              type="button"
              disabled={sending}
              onClick={() => void handleSend()}
              className="inline-flex cursor-pointer items-center gap-1.5 rounded-md bg-[#635BFF] px-4 py-2 text-xs font-semibold text-white hover:bg-[#5248E5] disabled:opacity-50"
            >
              <Send className="h-3.5 w-3.5" />
              {sending ? "Dispatching..." : "Dispatch Eligible Alerts via Brevo"}
            </button>
          </div>
        </div>
      </div>
    </div>
  );
}
