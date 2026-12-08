"use client";

import { useState } from "react";
import {
  AlertTriangle,
  CheckCircle2,
  FileUp,
  Loader2,
  Sparkles,
  X,
} from "lucide-react";
import { isValidUdyamFormat } from "@/lib/ruleParser";
import type {
  ActivityType,
  EnterpriseTier,
  ExtractInvoiceResponse,
} from "@/lib/types";

const SAMPLE_PO_NET90 = `PURCHASE ORDER & TAX INVOICE
Supplier: Deccan Precision Gears Pvt Ltd
Category: Micro Enterprise | Activity: Manufacturing
Udyam Registration No: UDYAM-MH-26-0055129
Udyam Reg Date: 2022-05-10
Invoice No: DPG-2027-412
Delivery Date: 2027-02-14
Payment Terms: Net-90 days from receipt (Written PO Agreement)
Total Amount: ₹5,00,000`;

const SAMPLE_REJECTION_EMAIL = `Subject: Quality Rejection Memo — Tolerance Deviation on Lot #12
From: QA Department (Sahyadri Auto Components)
Supplier: Konkan Alloy Foundries
Category: Small Enterprise | Activity: Manufacturing
Udyam: UDYAM-MH-27-0018432
Invoice No: KAF-2027-0194
Delivery Date: 2027-03-05
Amount: ₹4,20,000
Payment Terms: Net-45 (Written PO)
Objection Date: 2027-03-12
Reason: Surface porosity defects on 25 flange castings; supplier asked to rework and replace lot.`;

export interface VerifiedInvoiceSubmission {
  vendorName: string;
  udyamNumber: string | null;
  udyamRegistrationDate: string | null;
  enterpriseTier: EnterpriseTier;
  activityType: ActivityType;
  udyamVerified: boolean;
  invoiceNumber: string;
  amount: number;
  deliveryDate: string;
  hasWrittenAgreement: boolean;
  agreedCreditDays: number;
  hasDefectObjection: boolean;
  defectObjectionDate: string | null;
  defectReason: string | null;
}

interface ParseInvoiceModalProps {
  isOpen: boolean;
  isSaving: boolean;
  onClose: () => void;
  onSaveInvoice: (payload: VerifiedInvoiceSubmission) => Promise<void>;
}

export function ParseInvoiceModal({
  isOpen,
  isSaving,
  onClose,
  onSaveInvoice,
}: ParseInvoiceModalProps) {
  const [rawText, setRawText] = useState("");
  const [extracting, setExtracting] = useState(false);
  const [extractMeta, setExtractMeta] = useState<{
    source: string;
    confidence: string;
    warnings: string[];
  } | null>(null);
  const [errorMsg, setErrorMsg] = useState<string | null>(null);

  // Editable verification form fields
  const [vendorName, setVendorName] = useState("");
  const [udyamNumber, setUdyamNumber] = useState("");
  const [udyamRegDate, setUdyamRegDate] = useState("");
  const [enterpriseTier, setEnterpriseTier] = useState<EnterpriseTier>("Unknown");
  const [activityType, setActivityType] = useState<ActivityType>("Unknown");
  const [udyamVerified, setUdyamVerified] = useState(false);
  const [invoiceNumber, setInvoiceNumber] = useState("");
  const [amount, setAmount] = useState("");
  const [deliveryDate, setDeliveryDate] = useState("2027-02-14");
  const [hasWrittenAgreement, setHasWrittenAgreement] = useState(true);
  const [agreedCreditDays, setAgreedCreditDays] = useState("45");
  const [hasDefectObjection, setHasDefectObjection] = useState(false);
  const [defectObjectionDate, setDefectObjectionDate] = useState("");
  const [defectReason, setDefectReason] = useState("");

  if (!isOpen) return null;

  const udyamFormatOk = isValidUdyamFormat(udyamNumber);

  const runExtraction = async (textToParse: string, isEmptyScannedPdf = false) => {
    setExtracting(true);
    setErrorMsg(null);
    setExtractMeta(null);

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
      setUdyamNumber(d.udyam_number ?? "");
      setUdyamRegDate(d.udyam_registration_date ?? "");
      setEnterpriseTier(d.enterprise_tier);
      setActivityType(d.activity_type);
      setUdyamVerified(false); // Always require explicit human confirmation
      setInvoiceNumber(d.invoice_number ?? "");
      setAmount(d.amount ? String(d.amount) : "");
      setDeliveryDate(d.delivery_date ?? "2027-02-14");
      setHasWrittenAgreement(d.has_written_agreement);
      setAgreedCreditDays(String(d.agreed_credit_days ?? 0));
      setHasDefectObjection(d.detected_defect_dispute);
      setDefectObjectionDate(d.defect_objection_date ?? "");
      setDefectReason(d.defect_reason ?? "");
      setExtractMeta({
        source: payload.source,
        confidence: payload.confidence,
        warnings: payload.warnings,
      });
    } catch (err) {
      setErrorMsg(err instanceof Error ? err.message : "Network error during extraction.");
    } finally {
      setExtracting(false);
    }
  };

  const handleFile = async (file: File) => {
    setErrorMsg(null);
    const lower = file.name.toLowerCase();
    if (lower.endsWith(".txt") || file.type === "text/plain") {
      const content = await file.text();
      setRawText(content);
      await runExtraction(content, false);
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
          const line = tc.items
            .map((it) => ("str" in it ? it.str : ""))
            .join(" ");
          pages.push(line);
        }
        const fullText = pages.join("\n").trim();
        setRawText(fullText);
        if (!fullText) {
          await runExtraction("", true);
        } else {
          await runExtraction(fullText, false);
        }
      } catch (err) {
        setExtracting(false);
        setErrorMsg(
          err instanceof Error
            ? `Failed to read PDF: ${err.message}`
            : "Failed to read PDF file."
        );
      }
      return;
    }

    setErrorMsg("Unsupported file type. Please upload a .pdf or .txt file.");
  };

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setErrorMsg(null);
    const numAmount = Number(amount);
    if (!vendorName.trim() || !invoiceNumber.trim() || !Number.isFinite(numAmount) || numAmount <= 0 || !deliveryDate) {
      setErrorMsg("Vendor name, invoice number, positive amount, and delivery date are required.");
      return;
    }
    try {
      await onSaveInvoice({
        vendorName: vendorName.trim(),
        udyamNumber: udyamNumber.trim() ? udyamNumber.trim().toUpperCase() : null,
        udyamRegistrationDate: udyamRegDate.trim() || null,
        enterpriseTier,
        activityType,
        udyamVerified,
        invoiceNumber: invoiceNumber.trim(),
        amount: numAmount,
        deliveryDate,
        hasWrittenAgreement,
        agreedCreditDays: hasWrittenAgreement ? Math.max(0, Number(agreedCreditDays) || 0) : 0,
        hasDefectObjection,
        defectObjectionDate: hasDefectObjection ? defectObjectionDate || deliveryDate : null,
        defectReason: hasDefectObjection ? defectReason.trim() || "Written quality defect objection" : null,
      });
      onClose();
    } catch (err) {
      setErrorMsg(err instanceof Error ? err.message : "Failed to save invoice.");
    }
  };

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center bg-[#0A2540]/40 p-4 backdrop-blur-[1px]">
      <div className="flex max-h-[92vh] w-full max-w-3xl flex-col overflow-hidden rounded-xl border border-[#E3E8EE] bg-white shadow-2xl">
        <div className="flex items-center justify-between border-b border-[#E3E8EE] px-6 py-4">
          <div>
            <h3 className="text-base font-semibold text-[#0A2540]">
              Parse Invoice / PO / Defect Email
            </h3>
            <p className="text-xs text-[#697386]">
              Groq extracts structured fields only; PostgreSQL triggers enforce all Sec. 2(b) & Sec. 15 statutory deadlines.
            </p>
          </div>
          <button
            type="button"
            onClick={onClose}
            aria-label="Close modal"
            className="cursor-pointer rounded-md p-1.5 text-[#697386] hover:bg-[#F6F9FC] hover:text-[#0A2540]"
          >
            <X className="h-5 w-5" />
          </button>
        </div>

        <div className="flex-1 space-y-5 overflow-y-auto px-6 py-5">
          {/* Drag-and-drop & Sample Buttons */}
          <div className="grid grid-cols-1 gap-3 md:grid-cols-12">
            <label
              onDragOver={(e) => e.preventDefault()}
              onDrop={(e) => {
                e.preventDefault();
                const file = e.dataTransfer.files?.[0];
                if (file) void handleFile(file);
              }}
              className="flex cursor-pointer flex-col items-center justify-center rounded-lg border-2 border-dashed border-[#CBD5E1] bg-[#F6F9FC] p-4 text-center transition hover:border-[#635BFF] md:col-span-5"
            >
              <FileUp className="h-6 w-6 text-[#635BFF]" />
              <span className="mt-2 text-xs font-semibold text-[#0A2540]">
                Drop `.pdf` or `.txt` file here
              </span>
              <span className="mt-0.5 text-[11px] text-[#697386]">
                Client-side PDF text extraction (`pdfjs-dist`)
              </span>
              <input
                type="file"
                accept=".pdf,.txt,application/pdf,text/plain"
                className="hidden"
                onChange={(e) => {
                  const file = e.target.files?.[0];
                  if (file) void handleFile(file);
                }}
              />
            </label>

            <div className="flex flex-col gap-2 md:col-span-7">
              <div className="flex flex-wrap gap-2">
                <button
                  type="button"
                  onClick={() => {
                    setRawText(SAMPLE_PO_NET90);
                    void runExtraction(SAMPLE_PO_NET90, false);
                  }}
                  className="cursor-pointer rounded-md border border-[#E3E8EE] bg-white px-2.5 py-1 text-[11px] font-medium text-[#0A2540] hover:bg-[#F6F9FC]"
                >
                  Sample 1: Net-90 PO (Micro)
                </button>
                <button
                  type="button"
                  onClick={() => {
                    setRawText(SAMPLE_REJECTION_EMAIL);
                    void runExtraction(SAMPLE_REJECTION_EMAIL, false);
                  }}
                  className="cursor-pointer rounded-md border border-[#E3E8EE] bg-white px-2.5 py-1 text-[11px] font-medium text-[#0A2540] hover:bg-[#F6F9FC]"
                >
                  Sample 2: Quality Rejection Email
                </button>
              </div>
              <textarea
                rows={4}
                value={rawText}
                onChange={(e) => setRawText(e.target.value)}
                placeholder="Or paste raw Purchase Order, Invoice, or Quality Dispute email text..."
                className="w-full rounded-md border border-[#E3E8EE] p-2.5 font-mono text-xs text-[#0A2540] focus:border-[#635BFF] focus:outline-none"
              />
              <div className="flex justify-end">
                <button
                  type="button"
                  disabled={extracting || !rawText.trim()}
                  onClick={() => void runExtraction(rawText, false)}
                  className="inline-flex cursor-pointer items-center gap-1.5 rounded-md bg-[#0A2540] px-3 py-1.5 text-xs font-semibold text-white hover:bg-[#0A2540]/90 disabled:opacity-50"
                >
                  {extracting ? (
                    <Loader2 className="h-3.5 w-3.5 animate-spin" />
                  ) : (
                    <Sparkles className="h-3.5 w-3.5 text-[#635BFF]" />
                  )}
                  {extracting ? "Extracting..." : "Extract Fields"}
                </button>
              </div>
            </div>
          </div>

          {errorMsg && (
            <div className="flex items-start gap-2 rounded-md border border-red-200 bg-red-50 p-3 text-xs text-[#DF1B41]">
              <AlertTriangle className="mt-0.5 h-4 w-4 shrink-0" />
              <span>{errorMsg}</span>
            </div>
          )}

          {extractMeta && (
            <div className="rounded-md border border-[#E3E8EE] bg-[#F6F9FC] p-3 text-xs">
              <div className="flex items-center justify-between">
                <span className="font-semibold text-[#0A2540]">
                  Extraction Source:{" "}
                  <span className="font-mono text-[#635BFF]">{extractMeta.source}</span> (confidence:{" "}
                  {extractMeta.confidence})
                </span>
              </div>
              {extractMeta.warnings.length > 0 && (
                <ul className="mt-1.5 list-disc space-y-0.5 pl-4 text-[11px] text-amber-800">
                  {extractMeta.warnings.map((w, idx) => (
                    <li key={idx}>{w}</li>
                  ))}
                </ul>
              )}
            </div>
          )}

          {/* Editable Human Verification Form */}
          <form onSubmit={handleSubmit} className="space-y-4 border-t border-[#E3E8EE] pt-4">
            <h4 className="text-xs font-semibold uppercase tracking-wider text-[#697386]">
              Human Verification & Statutory Inputs
            </h4>

            <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
              <div>
                <label className="block text-xs font-medium text-[#425466]">
                  Supplier / Vendor Name *
                </label>
                <input
                  type="text"
                  required
                  value={vendorName}
                  onChange={(e) => setVendorName(e.target.value)}
                  className="mt-1 w-full rounded-md border border-[#E3E8EE] px-3 py-1.5 text-xs text-[#0A2540]"
                />
              </div>

              <div>
                <div className="flex items-center justify-between">
                  <label className="block text-xs font-medium text-[#425466]">
                    Udyam Number (UDYAM-XX-00-0000000)
                  </label>
                  {udyamNumber && (
                    <span
                      className={`text-[11px] font-medium ${
                        udyamFormatOk ? "text-emerald-700" : "text-[#DF1B41]"
                      }`}
                    >
                      {udyamFormatOk ? "Format Valid" : "Invalid Format"}
                    </span>
                  )}
                </div>
                <input
                  type="text"
                  placeholder="UDYAM-MH-26-0000000"
                  value={udyamNumber}
                  onChange={(e) => setUdyamNumber(e.target.value.toUpperCase())}
                  className="mt-1 w-full rounded-md border border-[#E3E8EE] px-3 py-1.5 font-mono text-xs text-[#0A2540]"
                />
              </div>

              <div>
                <label className="block text-xs font-medium text-[#425466]">
                  Enterprise Tier
                </label>
                <select
                  value={enterpriseTier}
                  onChange={(e) => setEnterpriseTier(e.target.value as EnterpriseTier)}
                  className="mt-1 w-full rounded-md border border-[#E3E8EE] bg-white px-3 py-1.5 text-xs text-[#0A2540]"
                >
                  <option value="Micro">Micro</option>
                  <option value="Small">Small</option>
                  <option value="Medium">Medium (Exempt)</option>
                  <option value="Unregistered">Unregistered (Exempt)</option>
                  <option value="Unknown">Unknown (Pending Review)</option>
                </select>
              </div>

              <div>
                <label className="block text-xs font-medium text-[#425466]">
                  Major Activity Type
                </label>
                <select
                  value={activityType}
                  onChange={(e) => setActivityType(e.target.value as ActivityType)}
                  className="mt-1 w-full rounded-md border border-[#E3E8EE] bg-white px-3 py-1.5 text-xs text-[#0A2540]"
                >
                  <option value="Manufacturing">Manufacturing</option>
                  <option value="Service">Service</option>
                  <option value="Trader">Trader (Excluded — PSL Only)</option>
                  <option value="Mixed_Unverified">Mixed / Unverified</option>
                  <option value="Unknown">Unknown (Pending Review)</option>
                </select>
              </div>

              <div>
                <label className="block text-xs font-medium text-[#425466]">
                  Invoice Number *
                </label>
                <input
                  type="text"
                  required
                  value={invoiceNumber}
                  onChange={(e) => setInvoiceNumber(e.target.value)}
                  className="mt-1 w-full rounded-md border border-[#E3E8EE] px-3 py-1.5 font-mono text-xs text-[#0A2540]"
                />
              </div>

              <div>
                <label className="block text-xs font-medium text-[#425466]">
                  Amount (₹) *
                </label>
                <input
                  type="number"
                  required
                  min={1}
                  step="0.01"
                  value={amount}
                  onChange={(e) => setAmount(e.target.value)}
                  className="tabular-nums mt-1 w-full rounded-md border border-[#E3E8EE] px-3 py-1.5 font-mono text-xs text-[#0A2540]"
                />
              </div>

              <div>
                <label className="block text-xs font-medium text-[#425466]">
                  Delivery / Service Date *
                </label>
                <input
                  type="date"
                  required
                  value={deliveryDate}
                  onChange={(e) => setDeliveryDate(e.target.value)}
                  className="mt-1 w-full rounded-md border border-[#E3E8EE] px-3 py-1.5 font-mono text-xs text-[#0A2540]"
                />
              </div>

              <div className="flex items-end gap-3">
                <label className="flex cursor-pointer items-center gap-2 text-xs text-[#0A2540]">
                  <input
                    type="checkbox"
                    checked={hasWrittenAgreement}
                    onChange={(e) => setHasWrittenAgreement(e.target.checked)}
                    className="accent-[#635BFF]"
                  />
                  Written Agreement?
                </label>
                {hasWrittenAgreement && (
                  <div className="flex-1">
                    <label className="block text-[11px] font-medium text-[#425466]">
                      Contract Credit Days
                    </label>
                    <input
                      type="number"
                      min={0}
                      max={365}
                      value={agreedCreditDays}
                      onChange={(e) => setAgreedCreditDays(e.target.value)}
                      className="mt-0.5 w-full rounded-md border border-[#E3E8EE] px-2.5 py-1 font-mono text-xs text-[#0A2540]"
                    />
                  </div>
                )}
              </div>
            </div>

            <div className="rounded-md border border-[#E3E8EE] bg-[#F6F9FC] p-3 space-y-2">
              <label className="flex cursor-pointer items-center gap-2 text-xs font-medium text-[#0A2540]">
                <input
                  type="checkbox"
                  checked={udyamVerified}
                  onChange={(e) => setUdyamVerified(e.target.checked)}
                  className="accent-[#635BFF]"
                />
                I confirmed this Udyam certificate on udyamregistration.gov.in (required to mark Eligible)
              </label>

              <label className="flex cursor-pointer items-center gap-2 text-xs font-medium text-[#0A2540]">
                <input
                  type="checkbox"
                  checked={hasDefectObjection}
                  onChange={(e) => setHasDefectObjection(e.target.checked)}
                  className="accent-[#635BFF]"
                />
                Attach written Sec. 2(b) defect objection (must be within 15 days of delivery)
              </label>

              {hasDefectObjection && (
                <div className="grid grid-cols-1 gap-2 pt-1 sm:grid-cols-2">
                  <input
                    type="date"
                    value={defectObjectionDate || deliveryDate}
                    onChange={(e) => setDefectObjectionDate(e.target.value)}
                    className="rounded-md border border-[#E3E8EE] bg-white px-2.5 py-1.5 font-mono text-xs text-[#0A2540]"
                  />
                  <input
                    type="text"
                    placeholder="Written defect reason..."
                    value={defectReason}
                    onChange={(e) => setDefectReason(e.target.value)}
                    className="rounded-md border border-[#E3E8EE] bg-white px-2.5 py-1.5 text-xs text-[#0A2540]"
                  />
                </div>
              )}
            </div>

            <div className="flex items-center justify-end gap-2 pt-2">
              <button
                type="button"
                onClick={onClose}
                className="cursor-pointer rounded-md border border-[#E3E8EE] bg-white px-4 py-2 text-xs font-medium text-[#425466] hover:bg-[#F6F9FC]"
              >
                Cancel
              </button>
              <button
                type="submit"
                disabled={isSaving}
                className="inline-flex cursor-pointer items-center gap-1.5 rounded-md bg-[#635BFF] px-4 py-2 text-xs font-semibold text-white hover:bg-[#5248E5] disabled:opacity-50"
              >
                <CheckCircle2 className="h-3.5 w-3.5" />
                {isSaving ? "Saving to Ledger..." : "Save to Statutory Ledger"}
              </button>
            </div>
          </form>
        </div>
      </div>
    </div>
  );
}
