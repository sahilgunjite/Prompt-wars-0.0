import { diffDaysIso } from "./arbitrage.ts";
import { formatInr } from "./formatters.ts";
import type { Invoice } from "./types.ts";

export function formatCompactLakhs(val: number): string {
  if (val >= 100000) {
    return `₹${(val / 100000).toFixed(2)}L`;
  }
  return formatInr(val);
}

export function getInvoiceStatusPill(
  inv: Invoice,
  asOfDate: string
): { label: string; cls: string } {
  if (inv.status === "Paid") {
    return {
      label: "Paid",
      cls: "bg-emerald-50 text-emerald-700 ring-1 ring-emerald-200/70",
    };
  }
  if (inv.status === "Disputed") {
    return {
      label: "Disputed",
      cls: "bg-blue-50 text-[#1864F2] ring-1 ring-blue-200/70",
    };
  }
  if (inv.vendor?.supplier_eligibility_status === "Not_Eligible") {
    return {
      label: "Exempt",
      cls: "bg-slate-100 text-slate-600 ring-1 ring-slate-200/80",
    };
  }
  if (!inv.vendor?.is_43bh_eligible) {
    return {
      label: "Review",
      cls: "bg-amber-50 text-amber-700 ring-1 ring-amber-200/70",
    };
  }
  if (inv.final_statutory_payment_deadline) {
    const daysLeft = diffDaysIso(asOfDate, inv.final_statutory_payment_deadline);
    if (daysLeft < 7) {
      return {
        label: daysLeft < 0 ? "Overdue" : "Critical < 7d",
        cls: "bg-red-50 text-red-600 ring-1 ring-red-200/70",
      };
    }
    if (daysLeft <= 15) {
      return {
        label: "Due < 15d",
        cls: "bg-amber-50 text-amber-700 ring-1 ring-amber-200/70",
      };
    }
  }
  return {
    label: "Scheduled",
    cls: "bg-indigo-50 text-[#1864F2] ring-1 ring-indigo-200/70",
  };
}

export function getPlainEnglishRule(inv: Invoice): {
  label: string;
  tooltip: string;
} {
  if (inv.vendor?.supplier_eligibility_status === "Not_Eligible") {
    return {
      label: "Exempt Vendor",
      tooltip:
        "Section 37(2)(g) Income-tax Act, 2025 & Section 43B(h): Medium enterprises, Traders (NIC 45/46/47), and Unregistered suppliers are exempt.",
    };
  }
  if (inv.status === "Disputed") {
    return {
      label: "Dispute Paused Clock",
      tooltip:
        "Section 2(b) MSMED Act, 2006: Written defect objection raised within 15 days of delivery pauses acceptance until supplier fixes the defect.",
    };
  }
  if (!inv.has_written_agreement) {
    return {
      label: "15-Day Unwritten Rule",
      tooltip:
        "Section 15 MSMED Act, 2006: Without a written agreement, payment is due within 15 calendar days of acceptance.",
    };
  }
  if (inv.agreed_credit_days > 45) {
    return {
      label: `${inv.agreed_credit_days}d contract cut to 45d by law`,
      tooltip: `Section 15 MSMED Act, 2006 overrides contractual Net-${inv.agreed_credit_days} terms down to the 45-day statutory ceiling.`,
    };
  }
  return {
    label: "45-Day Legal Rule",
    tooltip:
      "Section 15 MSMED Act, 2006: Written credit terms apply up to a maximum of 45 calendar days from acceptance.",
  };
}
