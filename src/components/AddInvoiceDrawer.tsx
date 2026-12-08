"use client";

import { useMemo, useState } from "react";
import {
  AlertTriangle,
  CalendarClock,
  CheckCircle2,
  FileUp,
  Loader2,
  Sparkles,
  X,
} from "lucide-react";
import { addDaysIso } from "@/lib/arbitrage";
import { formatShortDate } from "@/lib/formatters";
import { isValidUdyamFormat } from "@/lib/ruleParser";
import type {
  ActivityType,
  EnterpriseTier,
  ExtractInvoiceResponse,
  VerifiedInvoiceSubmission,
} from "@/lib/types";

const SAMPLE_PO_TEXT = `PURCHASE ORDER & TAX INVOICE
Supplier: Deccan Precision Gears Pvt Ltd
Category: Micro Enterprise | Activity: Manufacturing
Udyam Registration No: UDYAM-MH-26-0055129
Udyam Reg Date: 2022-05-10
Invoice No: DPG-2027-412
Delivery Date: 2027-02-14
Payment Terms: Net-90 days from receipt (Written PO Agreement)
Total Amount: ₹5,00,000`;

interface AddInvoiceDrawerProps {
  isOpen: boolean;
  isSaving: boolean;
  onClose: () => void;
  onSaveInvoice: (payload: VerifiedInvoiceSubmission) => Promise<void>;
}

export function AddInvoiceDrawer({
  isOpen,
  isSaving,
  onClose,
  onSaveInvoice,
}: AddInvoiceDrawerProps) {
  const [pasteText, setPasteText] = useState("");
  const [showPasteBox, setShowPasteBox] = useState(false);
  const [extracting, setExtracting] = useState(false);
  const [extractNotice, setExtractNotice] = useState<{
    source: string;
    warnings: string[];
  } | null>(null);
  const [errorMsg, setErrorMsg] = useState<string | null>(null);

  // Clean core form fields + optional Udyam verification
  const [vendorName, setVendorName] = useState("");
  const [enterpriseTier, setEnterpriseTier] = useState<EnterpriseTier>("Micro");
  const [activityType, setActivityType] = useState<ActivityType>("Manufacturing");
  const [invoiceNumber, setInvoiceNumber] = useState("");
  const [amount, setAmount] = useState("");
  const [deliveryDate, setDeliveryDate] = useState("2027-02-14");
  const [agreedCreditDays, setAgreedCreditDays] = useState("45");
  const [udyamNumber, setUdyamNumber] = useState("");
  const [udyamVerified, setUdyamVerified] = useState(true);

  const previewDeadline = useMemo(() => {
    if (!deliveryDate) return null;
    const days = Math.max(0, Number(agreedCreditDays) || 0);
    if (days === 0) {
      return {
        dueDate: addDaysIso(deliveryDate, 15),
        note: "No written credit period → 15-day statutory cap",
      };
    }
    if (days > 45) {
      return {
        dueDate: addDaysIso(deliveryDate, 45),
        note: `Net-${days} contract overridden to 45-day Sec. 15 cap`,
      };
    }
    return {
      dueDate: addDaysIso(deliveryDate, days),
      note: `Written contractual credit (${days} days)`,
    };
  }, [deliveryDate, agreedCreditDays]);

  if (!isOpen) return null;

  const udyamFormatOk = !udyamNumber.trim() || isValidUdyamFormat(udyamNumber);

  const runExtraction = async (textToParse: string, isEmptyScannedPdf = false) => {
    setExtracting(true);
    setErrorMsg(null);
    setExtractNotice(null);
    try {
      const res = await fetch("/api/extract-invoice", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          text: textToParse,
          isScannedPdfWithoutText: isEmptyScannedPdf,
        }),
      });
      const json = await res.json();
      if (!res.ok) {
        setErrorMsg(json.error ?? "Extraction failed.");
        return;
      }
      const payload = json as ExtractInvoiceResponse;
      const d = payload.data;
      setVendorName(d.vendor_name ?? "");
      setEnterpriseTier(d.enterprise_tier);
      setActivityType(d.activity_type);
      setInvoiceNumber(
        d.invoice_number ?? `INV-${Math.floor(1000 + Math.random() * 9000)}`
      );
      setAmount(d.amount ? String(d.amount) : "");
      setDeliveryDate(d.delivery_date ?? "2027-02-14");
      setAgreedCreditDays(String(d.has_written_agreement ? d.agreed_credit_days : 0));
      setUdyamNumber(d.udyam_number ?? "");
      setUdyamVerified(Boolean(d.udyam_number && isValidUdyamFormat(d.udyam_number)));
      setExtractNotice({
        source: payload.source,
        warnings: payload.warnings,
      });
    } catch (err) {
      setErrorMsg(err instanceof Error ? err.message : "Network error during AI fill.");
    } finally {
      setExtracting(false);
    }
  };

  const handleFileUpload = async (file: File) => {
    setErrorMsg(null);
    const lower = file.name.toLowerCase();
    if (lower.endsWith(".txt") || file.type === "text/plain") {
      const txt = await file.text();
      setPasteText(txt);
      await runExtraction(txt, false);
      return;
    }
    if (lower.endsWith(".pdf") || file.type === "application/pdf") {
      try {
        setExtracting(true);
        const pdfjsLib = await import("pdfjs-dist");
        pdfjsLib.GlobalWorkerOptions.workerSrc = new URL(
          "pdfjs-dist/build/pdf.worker.min.mjs",
          import.meta.url
        ).toString();
        const buffer = await file.arrayBuffer();
        const doc = await pdfjsLib.getDocument({ data: buffer }).promise;
        const pages: string[] = [];
        for (let p = 1; p <= doc.numPages; p++) {
          const page = await doc.getPage(p);
          const tc = await page.getTextContent();
          pages.push(tc.items.map((it) => ("str" in it ? it.str : "")).join(" "));
        }
        const fullText = pages.join("\n").trim();
        setPasteText(fullText);
        await runExtraction(fullText, fullText.length === 0);
      } catch (err) {
        setExtracting(false);
        setErrorMsg(err instanceof Error ? err.message : "Failed to read PDF.");
      }
      return;
    }
    setErrorMsg("Please upload a .pdf or .txt invoice/purchase order.");
  };

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setErrorMsg(null);
    const numAmount = Number(amount);
    const days = Math.max(0, Number(agreedCreditDays) || 0);

    if (
      !vendorName.trim() ||
      !Number.isFinite(numAmount) ||
      numAmount <= 0 ||
      !deliveryDate
    ) {
      setErrorMsg("Please fill Vendor Name, positive Invoice Amount, and Delivery Date.");
      return;
    }

    const finalInvoiceNumber =
      invoiceNumber.trim() ||
      `INV-${new Date().getFullYear()}-${Math.floor(100 + Math.random() * 900)}`;

    try {
      await onSaveInvoice({
        vendorName: vendorName.trim(),
        udyamNumber: udyamNumber.trim() ? udyamNumber.trim().toUpperCase() : null,
        udyamRegistrationDate: null,
        enterpriseTier,
        activityType,
        udyamVerified: Boolean(
          udyamNumber.trim() && isValidUdyamFormat(udyamNumber) && udyamVerified
        ),
        invoiceNumber: finalInvoiceNumber,
        amount: numAmount,
        deliveryDate,
        hasWrittenAgreement: days > 0,
        agreedCreditDays: days,
        hasDefectObjection: false,
        defectObjectionDate: null,
        defectReason: null,
      });
      onClose();
    } catch (err) {
      setErrorMsg(err instanceof Error ? err.message : "Could not save invoice.");
    }
  };

  return (
    <div
      role="dialog"
      aria-modal="true"
      aria-label="Add MSME Invoice"
      className="fixed inset-0 z-50 flex justify-end bg-[#162038]/40 backdrop-blur-[1px]"
    >
      <div className="flex h-full w-full max-w-lg flex-col bg-white shadow-2xl">
        {/* Header */}
        <div className="flex items-center justify-between gap-2 border-b border-[#E8EEF5] px-4 py-3.5 sm:px-6 sm:py-4">
          <div>
            <h3 className="text-lg font-bold text-[#111827]">Add MSME Invoice</h3>
            <p className="text-xs text-[#6B7280]">
              Auto-fill with AI or enter details manually — legal due date updates live.
            </p>
          </div>
          <button
            type="button"
            onClick={onClose}
            aria-label="Close Add Invoice drawer"
            className="cursor-pointer rounded-xl p-1.5 text-[#6B7280] hover:bg-[#F5F7FB] hover:text-[#111827]"
          >
            <X className="h-5 w-5" />
          </button>
        </div>

        <div className="flex-1 space-y-5 overflow-y-auto px-4 py-4 sm:px-6 sm:py-5">
          {/* Highlighted Quick Auto-Fill Box */}
          <div className="rounded-2xl border border-[#DCE8FF] bg-[#EAF2FF]/70 p-4">
            <div className="flex items-center justify-between gap-2">
              <div className="flex items-center gap-2">
                <Sparkles className="h-4 w-4 text-[#1864F2]" />
                <span className="text-xs font-bold text-[#111827]">
                  Quick Auto-Fill with AI
                </span>
              </div>
              {extracting && (
                <span className="inline-flex items-center gap-1 text-[11px] font-medium text-[#1864F2]">
                  <Loader2 className="h-3.5 w-3.5 animate-spin" />
                  Extracting...
                </span>
              )}
            </div>

            <div className="mt-3 flex flex-wrap gap-2">
              <button
                type="button"
                disabled={extracting}
                onClick={() => {
                  setPasteText(SAMPLE_PO_TEXT);
                  void runExtraction(SAMPLE_PO_TEXT, false);
                }}
                className="inline-flex cursor-pointer items-center gap-1.5 rounded-xl bg-white px-3 py-2 text-xs font-semibold text-[#1864F2] shadow-xs ring-1 ring-[#DCE8FF] transition hover:bg-slate-50 disabled:opacity-60"
              >
                <Sparkles className="h-3.5 w-3.5" />
                Try Sample Purchase Order
              </button>

              <label className="inline-flex cursor-pointer items-center gap-1.5 rounded-xl bg-[#1864F2] px-3 py-2 text-xs font-semibold text-white shadow-xs transition hover:bg-[#1557D0]">
                <FileUp className="h-3.5 w-3.5" />
                Upload PDF / TXT
                <input
                  type="file"
                  accept=".pdf,.txt,application/pdf,text/plain"
                  className="hidden"
                  onChange={(e) => {
                    const f = e.target.files?.[0];
                    if (f) void handleFileUpload(f);
                  }}
                />
              </label>

              <button
                type="button"
                onClick={() => setShowPasteBox((v) => !v)}
                className="cursor-pointer rounded-xl px-2.5 py-2 text-xs font-medium text-[#4B5563] hover:bg-white/60"
              >
                {showPasteBox ? "Hide Paste Box" : "Paste Text"}
              </button>
            </div>

            {showPasteBox && (
              <div className="mt-3 space-y-2">
                <textarea
                  rows={3}
                  value={pasteText}
                  onChange={(e) => setPasteText(e.target.value)}
                  placeholder="Paste PO, invoice, or supplier email text..."
                  className="w-full rounded-xl border border-[#DCE8FF] bg-white p-2.5 text-xs text-[#111827] focus:border-[#1864F2] focus:outline-none"
                />
                <div className="flex justify-end">
                  <button
                    type="button"
                    disabled={extracting || !pasteText.trim()}
                    onClick={() => void runExtraction(pasteText, false)}
                    className="cursor-pointer rounded-lg bg-[#162038] px-3 py-1.5 text-xs font-semibold text-white hover:bg-[#162038]/90 disabled:opacity-50"
                  >
                    Fill Form from Text
                  </button>
                </div>
              </div>
            )}

            {extractNotice && (
              <div className="mt-2.5 rounded-xl bg-white/80 px-3 py-2 text-[11px] text-[#4B5563]">
                Auto-filled via{" "}
                <span className="font-mono font-semibold text-[#1864F2]">
                  {extractNotice.source}
                </span>
                . Review the 6 fields below before saving.
              </div>
            )}
          </div>

          {errorMsg && (
            <div className="flex items-start gap-2 rounded-xl border border-red-200 bg-red-50 p-3 text-xs text-red-700">
              <AlertTriangle className="mt-0.5 h-4 w-4 shrink-0" />
              <span>{errorMsg}</span>
            </div>
          )}

          {/* Clean 6-Field Form */}
          <form onSubmit={handleSubmit} className="space-y-4">
            <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
              <div className="sm:col-span-2">
                <label className="block text-xs font-semibold text-[#111827]">
                  1. Vendor Name *
                </label>
                <input
                  type="text"
                  required
                  placeholder="e.g. Deccan Precision Gears Pvt Ltd"
                  value={vendorName}
                  onChange={(e) => setVendorName(e.target.value)}
                  className="mt-1.5 w-full rounded-xl border border-[#E8EEF5] px-3.5 py-2 text-sm text-[#111827] focus:border-[#1864F2] focus:outline-none"
                />
              </div>

              <div>
                <label className="block text-xs font-semibold text-[#111827]">
                  2. Enterprise Tier
                </label>
                <select
                  value={enterpriseTier}
                  onChange={(e) => setEnterpriseTier(e.target.value as EnterpriseTier)}
                  className="mt-1.5 w-full rounded-xl border border-[#E8EEF5] bg-white px-3 py-2 text-sm text-[#111827] focus:border-[#1864F2] focus:outline-none"
                >
                  <option value="Micro">Micro (Covered)</option>
                  <option value="Small">Small (Covered)</option>
                  <option value="Medium">Medium (Exempt)</option>
                  <option value="Unregistered">Unregistered (Exempt)</option>
                  <option value="Unknown">Unknown (Review)</option>
                </select>
              </div>

              <div>
                <label className="block text-xs font-semibold text-[#111827]">
                  3. Activity Type
                </label>
                <select
                  value={activityType}
                  onChange={(e) => setActivityType(e.target.value as ActivityType)}
                  className="mt-1.5 w-full rounded-xl border border-[#E8EEF5] bg-white px-3 py-2 text-sm text-[#111827] focus:border-[#1864F2] focus:outline-none"
                >
                  <option value="Manufacturing">Manufacturing</option>
                  <option value="Service">Service</option>
                  <option value="Trader">Trader (Exempt)</option>
                  <option value="Unknown">Unknown (Review)</option>
                </select>
              </div>

              <div>
                <label className="block text-xs font-semibold text-[#111827]">
                  4. Invoice Amount (₹) *
                </label>
                <input
                  type="number"
                  required
                  min={1}
                  step="0.01"
                  placeholder="500000"
                  value={amount}
                  onChange={(e) => setAmount(e.target.value)}
                  className="tabular-nums mt-1.5 w-full rounded-xl border border-[#E8EEF5] px-3.5 py-2 font-mono text-sm text-[#111827] focus:border-[#1864F2] focus:outline-none"
                />
              </div>

              <div>
                <label className="block text-xs font-semibold text-[#111827]">
                  5. Delivery Date *
                </label>
                <input
                  type="date"
                  required
                  value={deliveryDate}
                  onChange={(e) => setDeliveryDate(e.target.value)}
                  className="mt-1.5 w-full rounded-xl border border-[#E8EEF5] px-3.5 py-2 font-mono text-sm text-[#111827] focus:border-[#1864F2] focus:outline-none"
                />
              </div>

              <div>
                <label className="block text-xs font-semibold text-[#111827]">
                  6. Written Credit Days
                </label>
                <input
                  type="number"
                  min={0}
                  max={365}
                  value={agreedCreditDays}
                  onChange={(e) => setAgreedCreditDays(e.target.value)}
                  className="tabular-nums mt-1.5 w-full rounded-xl border border-[#E8EEF5] px-3.5 py-2 font-mono text-sm text-[#111827] focus:border-[#1864F2] focus:outline-none"
                />
                <p className="mt-1 text-[11px] text-[#6B7280]">
                  Enter 0 for unwritten orders (15d rule).
                </p>
              </div>

              <div>
                <label className="block text-xs font-semibold text-[#111827]">
                  Invoice # (Optional)
                </label>
                <input
                  type="text"
                  placeholder="DPG-2027-412"
                  value={invoiceNumber}
                  onChange={(e) => setInvoiceNumber(e.target.value)}
                  className="mt-1.5 w-full rounded-xl border border-[#E8EEF5] px-3.5 py-2 font-mono text-sm text-[#111827] focus:border-[#1864F2] focus:outline-none"
                />
              </div>
            </div>

            {/* Udyam Confirmation Row */}
            <div className="rounded-xl border border-[#E8EEF5] bg-[#F5F7FB] p-3.5 space-y-2">
              <div className="flex items-center justify-between gap-2">
                <label className="text-xs font-semibold text-[#111827]">
                  Udyam Number (optional for verification)
                </label>
                {udyamNumber && (
                  <span
                    className={`text-[11px] font-semibold ${
                      udyamFormatOk ? "text-emerald-600" : "text-red-600"
                    }`}
                  >
                    {udyamFormatOk ? "Format OK" : "Invalid format"}
                  </span>
                )}
              </div>
              <input
                type="text"
                placeholder="UDYAM-MH-26-0055129"
                value={udyamNumber}
                onChange={(e) => setUdyamNumber(e.target.value.toUpperCase())}
                className="w-full rounded-lg border border-[#E8EEF5] bg-white px-3 py-1.5 font-mono text-xs text-[#111827]"
              />
              {udyamNumber.trim() && isValidUdyamFormat(udyamNumber) && (
                <label className="flex cursor-pointer items-center gap-2 text-xs text-[#4B5563]">
                  <input
                    type="checkbox"
                    checked={udyamVerified}
                    onChange={(e) => setUdyamVerified(e.target.checked)}
                    className="accent-[#1864F2]"
                  />
                  Mark Udyam certificate verified on portal
                </label>
              )}
            </div>

            {/* Live Legal Due Date Preview */}
            {previewDeadline && (
              <div className="flex items-center justify-between rounded-xl border border-emerald-200 bg-emerald-50/70 px-4 py-3">
                <div className="flex items-center gap-2.5">
                  <CalendarClock className="h-4 w-4 text-emerald-700" />
                  <div>
                    <div className="text-xs font-semibold text-emerald-950">
                      Preview Legal Due Date:{" "}
                      <span className="font-mono">
                        {formatShortDate(previewDeadline.dueDate)}
                      </span>
                    </div>
                    <div className="text-[11px] text-emerald-800">
                      {previewDeadline.note}
                    </div>
                  </div>
                </div>
              </div>
            )}

            <div className="flex flex-wrap items-center justify-end gap-2 pt-2">
              <button
                type="button"
                onClick={onClose}
                className="cursor-pointer rounded-xl border border-[#E8EEF5] bg-white px-4 py-2 text-xs font-semibold text-[#4B5563] hover:bg-[#F5F7FB]"
              >
                Cancel
              </button>
              <button
                type="submit"
                disabled={isSaving}
                className="inline-flex cursor-pointer items-center gap-1.5 rounded-xl bg-[#1864F2] px-5 py-2 text-xs font-semibold text-white shadow-sm transition hover:bg-[#1557D0] disabled:opacity-50"
              >
                <CheckCircle2 className="h-4 w-4" />
                {isSaving ? "Saving..." : "Save Invoice"}
              </button>
            </div>
          </form>
        </div>
      </div>
    </div>
  );
}
