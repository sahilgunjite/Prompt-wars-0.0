"use client";

import { AlertCircle, CheckCircle2, ShieldAlert, ShieldCheck } from "lucide-react";
import { formatInr } from "@/lib/formatters";
import type { Invoice } from "@/lib/types";

interface VendorsViewProps {
  invoices: Invoice[];
  isBusy: boolean;
  onVerifyVendor: (invoice: Invoice) => Promise<void>;
  onSelectInvoice: (invoice: Invoice) => void;
}

export function VendorsView({
  invoices,
  isBusy,
  onVerifyVendor,
  onSelectInvoice,
}: VendorsViewProps) {
  // Deduplicate vendors while preserving their pending/total exposure
  const vendorMap = new Map<
    string,
    { invoice: Invoice; totalAmount: number; invoiceCount: number }
  >();

  for (const inv of invoices) {
    if (!inv.vendor) continue;
    const existing = vendorMap.get(inv.vendor.id);
    if (existing) {
      existing.totalAmount += Number(inv.amount);
      existing.invoiceCount += 1;
    } else {
      vendorMap.set(inv.vendor.id, {
        invoice: inv,
        totalAmount: Number(inv.amount),
        invoiceCount: 1,
      });
    }
  }

  const vendors = [...vendorMap.values()];

  return (
    <div className="space-y-5">
      <div>
        <h1 className="text-2xl font-bold tracking-tight text-[#111827]">MSME Vendors</h1>
        <p className="mt-0.5 text-sm text-[#6B7280]">
          Udyam registration classification and statutory eligibility across suppliers
        </p>
      </div>

      <div className="grid grid-cols-1 gap-4 md:grid-cols-2 xl:grid-cols-3">
        {vendors.map(({ invoice, totalAmount, invoiceCount }) => {
          const v = invoice.vendor!;
          const tierBadgeCls =
            v.enterprise_tier === "Micro"
              ? "bg-blue-50 text-[#1864F2]"
              : v.enterprise_tier === "Small"
                ? "bg-teal-50 text-teal-700"
                : "bg-slate-100 text-slate-600";

          return (
            <div
              key={v.id}
              className="saas-card flex min-w-0 flex-col justify-between p-5"
            >
              <div>
                <div className="flex items-start justify-between gap-2">
                  <div className="min-w-0">
                    <h3 className="break-words text-sm font-bold text-[#111827]">
                      {v.name}
                    </h3>
                    <p className="mt-0.5 break-all font-mono text-xs text-[#6B7280]">
                      {v.udyam_number ?? "No Udyam Number"}
                    </p>
                  </div>
                  <span
                    className={`shrink-0 rounded-full px-2.5 py-0.5 text-[11px] font-semibold ${tierBadgeCls}`}
                  >
                    {v.enterprise_tier}
                  </span>
                </div>

                <div className="mt-3 flex flex-wrap items-center gap-2 text-xs">
                  <span className="rounded-lg bg-[#F5F7FB] px-2 py-1 font-medium text-[#4B5563]">
                    {v.activity_type}
                  </span>
                  {v.supplier_eligibility_status === "Eligible" ? (
                    <span className="inline-flex items-center gap-1 rounded-lg bg-emerald-50 px-2 py-1 font-semibold text-emerald-700">
                      <ShieldCheck className="h-3.5 w-3.5" />
                      Covered (Sec. 15 / 37(2)(g))
                    </span>
                  ) : v.supplier_eligibility_status === "Not_Eligible" ? (
                    <span className="inline-flex items-center gap-1 rounded-lg bg-slate-100 px-2 py-1 font-medium text-slate-600">
                      <CheckCircle2 className="h-3.5 w-3.5" />
                      Exempt
                    </span>
                  ) : v.supplier_eligibility_status === "Historical_Status_Review" ? (
                    <span className="inline-flex items-center gap-1 rounded-lg bg-amber-50 px-2 py-1 font-semibold text-amber-700">
                      <ShieldAlert className="h-3.5 w-3.5" />
                      Historical Review
                    </span>
                  ) : (
                    <span className="inline-flex items-center gap-1 rounded-lg bg-amber-50 px-2 py-1 font-semibold text-amber-700">
                      <AlertCircle className="h-3.5 w-3.5" />
                      Pending Portal Verify
                    </span>
                  )}
                </div>

                {v.eligibility_reason && (
                  <p className="mt-3 text-xs leading-relaxed text-[#6B7280]">
                    {v.eligibility_reason}
                  </p>
                )}
              </div>

              <div className="mt-4 flex flex-wrap items-center justify-between gap-3 border-t border-[#E8EEF5] pt-3">
                <div>
                  <div className="text-[11px] text-[#6B7280]">
                    {invoiceCount} Invoice(s)
                  </div>
                  <div className="tabular-nums text-sm font-bold text-[#111827]">
                    {formatInr(totalAmount)}
                  </div>
                </div>

                <div className="flex items-center gap-2">
                  {v.supplier_eligibility_status === "Pending_Verification" &&
                    v.udyam_format_valid &&
                    (v.enterprise_tier === "Micro" || v.enterprise_tier === "Small") &&
                    (v.activity_type === "Manufacturing" ||
                      v.activity_type === "Service") && (
                      <button
                        type="button"
                        disabled={isBusy}
                        onClick={() => void onVerifyVendor(invoice)}
                        className="cursor-pointer rounded-xl bg-emerald-600 px-3 py-1.5 text-xs font-semibold text-white hover:bg-emerald-700 disabled:opacity-50"
                      >
                        Verify Portal
                      </button>
                    )}
                  <button
                    type="button"
                    onClick={() => onSelectInvoice(invoice)}
                    className="cursor-pointer rounded-xl border border-[#E8EEF5] px-3 py-1.5 text-xs font-semibold text-[#1864F2] hover:bg-[#F5F7FB]"
                  >
                    Inspect
                  </button>
                </div>
              </div>
            </div>
          );
        })}
      </div>
    </div>
  );
}
