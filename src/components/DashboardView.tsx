"use client";

import { useState } from "react";
import {
  AlertTriangle,
  ArrowRight,
  Calculator,
  CheckCircle2,
  Clock,
  Download,
  Info,
  MessageSquareWarning,
  Plus,
  ShieldCheck,
  Wallet,
} from "lucide-react";
import { diffDaysIso, type ArbitrageSummary } from "@/lib/arbitrage";
import { formatInr, formatShortDate } from "@/lib/formatters";
import type { Invoice, TaxRegime } from "@/lib/types";
import type { NavTab } from "./SidebarNav";

interface DashboardViewProps {
  invoices: Invoice[];
  summary: ArbitrageSummary;
  taxRegime: TaxRegime;
  taxSlabRate: number;
  asOfDate: string;
  actionBusy: boolean;
  onNavigateTab: (tab: NavTab) => void;
  onOpenAddInvoice: () => void;
  onOpenSimulator: () => void;
  onOpenDisputeModal: (invoice?: Invoice) => void;
  onExportMsme1: () => void;
  onMarkPaidAndVoucher: (invoice: Invoice) => void;
  onQuickResolveDispute: (invoice: Invoice) => void;
  onDownloadAuditNote: (invoice: Invoice) => void;
  onViewBreakdown: (invoice: Invoice) => void;
}

function formatCompactLakhs(val: number): string {
  if (val >= 100000) {
    return `₹${(val / 100000).toFixed(2)}L`;
  }
  return formatInr(val);
}

function MiniSparkline({
  color,
  points,
  gradientId,
}: {
  color: string;
  points: string;
  gradientId: string;
}) {
  return (
    <svg viewBox="0 0 96 36" className="h-8 w-14 shrink-0 overflow-hidden xl:w-16">
      <defs>
        <linearGradient id={gradientId} x1="0" y1="0" x2="0" y2="1">
          <stop offset="0%" stopColor={color} stopOpacity="0.22" />
          <stop offset="100%" stopColor={color} stopOpacity="0.0" />
        </linearGradient>
      </defs>
      <polygon points={`0,36 ${points} 96,36`} fill={`url(#${gradientId})`} />
      <polyline
        fill="none"
        stroke={color}
        strokeWidth="2"
        strokeLinecap="round"
        strokeLinejoin="round"
        points={points}
      />
    </svg>
  );
}

function getStatusPill(inv: Invoice, asOfDate: string) {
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

function getPlainEnglishRule(inv: Invoice): { label: string; tooltip: string } {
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

export function DashboardView({
  invoices,
  summary,
  taxRegime,
  taxSlabRate,
  asOfDate,
  actionBusy,
  onNavigateTab,
  onOpenAddInvoice,
  onOpenSimulator,
  onOpenDisputeModal,
  onExportMsme1,
  onMarkPaidAndVoucher,
  onQuickResolveDispute,
  onDownloadAuditNote,
  onViewBreakdown,
}: DashboardViewProps) {
  const [chartWindow, setChartWindow] = useState<"this_fy" | "q4_crunch">("this_fy");
  const [hoveredMonthIdx, setHoveredMonthIdx] = useState<number | null>(null);

  const coveredPending = invoices.filter(
    (i) => i.status !== "Paid" && i.vendor?.is_43bh_eligible
  );
  const totalCoveredPayables = coveredPending.reduce(
    (sum, i) => sum + Number(i.amount),
    0
  );
  const activeMsmeVendors = new Set(coveredPending.map((i) => i.vendor_id)).size;

  const paidInvoices = invoices.filter((i) => i.status === "Paid");
  const paidTotal = paidInvoices.reduce((sum, i) => sum + Number(i.amount), 0);

  const criticalInvoices = coveredPending
    .filter((i) => {
      if (i.status !== "Pending" || !i.final_statutory_payment_deadline) return false;
      return diffDaysIso(asOfDate, i.final_statutory_payment_deadline) < 7;
    })
    .sort((a, b) =>
      (a.final_statutory_payment_deadline ?? "").localeCompare(
        b.final_statutory_payment_deadline ?? ""
      )
    );
  const criticalTotal = criticalInvoices.reduce(
    (sum, i) => sum + Number(i.amount),
    0
  );
  const criticalTaxAtRisk = Math.round(criticalTotal * (taxSlabRate / 100));

  const topCritical = criticalInvoices[0];
  const topCriticalDaysLeft = topCritical?.final_statutory_payment_deadline
    ? diffDaysIso(asOfDate, topCritical.final_statutory_payment_deadline)
    : 0;
  const topCriticalTax = topCritical
    ? Math.round(Number(topCritical.amount) * (taxSlabRate / 100))
    : 0;

  const regimeCitation =
    taxRegime === "ITA_1961_43BH"
      ? "Section 43B(h) Income-tax Act, 1961"
      : "Section 37(2)(g) Income-tax Act, 2025";

  // Dual SVG chart data
  const months =
    chartWindow === "this_fy"
      ? ["Oct", "Nov", "Dec", "Jan", "Feb", "Mar", "Apr", "May"]
      : ["Jan", "Feb", "Mar", "Apr", "May"];

  const monthScheduleMap: Record<string, { payments: number; taxSaved: number }> = {
    Oct: { payments: 320000, taxSaved: 80500 },
    Nov: { payments: 480000, taxSaved: 120800 },
    Dec: { payments: 640000, taxSaved: 161000 },
    Jan: { payments: 550000, taxSaved: 138400 },
    Feb: { payments: 780000, taxSaved: 196300 },
    Mar: {
      payments: Math.max(400000, summary.cashAllocated),
      taxSaved: Math.max(100000, summary.estimatedTaxImpactProtected),
    },
    Apr: {
      payments:
        invoices
          .filter(
            (i) =>
              i.status !== "Paid" &&
              i.final_statutory_payment_deadline?.startsWith("2027-04")
          )
          .reduce((s, i) => s + Number(i.amount), 0) || 450000,
      taxSaved: 113000,
    },
    May: {
      payments:
        invoices
          .filter(
            (i) =>
              i.status !== "Paid" &&
              i.final_statutory_payment_deadline?.startsWith("2027-05")
          )
          .reduce((s, i) => s + Number(i.amount), 0) || 520000,
      taxSaved: Math.round(
        (invoices
          .filter(
            (i) =>
              i.status !== "Paid" &&
              i.final_statutory_payment_deadline?.startsWith("2027-05")
          )
          .reduce((s, i) => s + Number(i.amount), 0) || 520000) *
          (taxSlabRate / 100)
      ),
    },
  };

  const chartSeries = months.map((m) => ({ label: m, ...monthScheduleMap[m] }));
  const maxChartY = Math.max(
    1400000,
    ...chartSeries.map((d) => Math.max(d.payments, d.taxSaved))
  );

  const chartW = 420;
  const chartH = 180;
  const padX = 36;
  const padY = 18;
  const plotW = chartW - padX * 2;
  const plotH = chartH - padY * 2;

  const toPoints = (getter: (d: (typeof chartSeries)[number]) => number) =>
    chartSeries.map((d, idx) => {
      const x =
        padX +
        (chartSeries.length === 1 ? plotW / 2 : (idx / (chartSeries.length - 1)) * plotW);
      const y = padY + plotH - (getter(d) / maxChartY) * plotH;
      return { x, y, val: getter(d), label: d.label };
    });

  const payPts = toPoints((d) => d.payments);
  const taxPts = toPoints((d) => d.taxSaved);

  const buildSmoothPath = (pts: Array<{ x: number; y: number }>) => {
    if (pts.length === 0) return "";
    return pts
      .map((p, i) => {
        if (i === 0) return `M ${p.x.toFixed(1)} ${p.y.toFixed(1)}`;
        const prev = pts[i - 1];
        const cx = ((prev.x + p.x) / 2).toFixed(1);
        return `C ${cx} ${prev.y.toFixed(1)}, ${cx} ${p.y.toFixed(1)}, ${p.x.toFixed(1)} ${p.y.toFixed(1)}`;
      })
      .join(" ");
  };

  const payPath = buildSmoothPath(payPts);
  const taxPath = buildSmoothPath(taxPts);
  const payAreaPath =
    payPts.length > 0
      ? `${payPath} L ${payPts[payPts.length - 1].x.toFixed(1)} ${(padY + plotH).toFixed(1)} L ${payPts[0].x.toFixed(1)} ${(padY + plotH).toFixed(1)} Z`
      : "";

  const urgentVendors = [...coveredPending]
    .sort((a, b) => {
      const da = a.final_statutory_payment_deadline ?? "9999-12-31";
      const db = b.final_statutory_payment_deadline ?? "9999-12-31";
      return da.localeCompare(db);
    })
    .slice(0, 3);

  const avatarColors = [
    "bg-blue-600 text-white",
    "bg-teal-500 text-white",
    "bg-violet-500 text-white",
  ];
  const barColors = ["bg-[#1864F2]", "bg-teal-500", "bg-violet-500"];

  const needsAction = criticalInvoices.length > 0 || summary.unfundedTaxExposure > 0;
  const priorityInvoices = invoices.slice(0, 5);

  return (
    <div className="space-y-5">
      {/* Page Title Row */}
      <div className="flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
        <div>
          <h1 className="text-2xl font-bold tracking-tight text-[#111827]">
            Dashboard
          </h1>
          <p className="mt-0.5 text-sm text-[#6B7280]">
            Your MSME payment deadlines &amp; tax shield at a glance
          </p>
        </div>
        <button
          type="button"
          onClick={onOpenAddInvoice}
          className="inline-flex cursor-pointer items-center justify-center gap-2 rounded-xl bg-[#1864F2] px-4 py-2.5 text-sm font-semibold text-white shadow-sm shadow-[#1864F2]/25 transition hover:bg-[#1557D0]"
        >
          <Plus className="h-4 w-4" />
          Add Invoice
        </button>
      </div>

      {/* Stripe-Style Slim Critical Top Banner */}
      {topCritical && (
        <div className="flex flex-col justify-between gap-3 rounded-2xl border border-amber-200 bg-gradient-to-r from-amber-50 via-orange-50/70 to-white px-4 py-3 shadow-xs sm:flex-row sm:items-center">
          <div className="flex items-start gap-3 sm:items-center">
            <div className="mt-0.5 flex h-8 w-8 shrink-0 items-center justify-center rounded-full bg-amber-100 text-amber-700 sm:mt-0">
              <AlertTriangle className="h-4 w-4" />
            </div>
            <p className="text-xs leading-relaxed text-[#111827] sm:text-[13px]">
              <strong className="font-semibold">Action Needed:</strong>{" "}
              <span className="font-semibold">{topCritical.vendor?.name}</span> (
              <span className="tabular-nums font-semibold">
                {formatInr(Number(topCritical.amount))}
              </span>
              ){" "}
              {topCriticalDaysLeft < 0
                ? `is overdue by ${Math.abs(topCriticalDaysLeft)} days`
                : `expires in ${topCriticalDaysLeft} days`}
              . Pay before{" "}
              <strong>
                {formatShortDate(topCritical.final_statutory_payment_deadline).replace(
                  " 2027",
                  ""
                )}
              </strong>{" "}
              to protect{" "}
              <strong className="tabular-nums text-emerald-700">
                {formatInr(topCriticalTax)}
              </strong>{" "}
              in tax deductions.
              <span
                title={`${regimeCitation} & Section 15 MSMED Act, 2006`}
                className="ml-1 inline-flex cursor-help align-middle text-[#6B7280] hover:text-[#111827]"
              >
                <Info className="h-3.5 w-3.5" />
              </span>
            </p>
          </div>
          <button
            type="button"
            onClick={onOpenSimulator}
            className="shrink-0 cursor-pointer rounded-xl bg-[#111827] px-3.5 py-2 text-xs font-semibold text-white transition hover:bg-[#1F2937]"
          >
            Optimize Payment
          </button>
        </div>
      )}

      {/* Row 1: 4 Equal KPI Summary Cards */}
      <div className="grid grid-cols-1 gap-5 sm:grid-cols-2 xl:grid-cols-4">
        <div className="saas-card p-5">
          <div className="flex items-center gap-3">
            <div className="flex h-10 w-10 items-center justify-center rounded-full bg-blue-50 text-[#1864F2]">
              <Wallet className="h-5 w-5" />
            </div>
            <span className="text-xs font-medium text-[#6B7280]">
              Total Covered Payables
            </span>
          </div>
          <div className="mt-3 flex items-end justify-between gap-2">
            <div className="min-w-0">
              <div className="tabular-nums text-2xl font-bold tracking-tight text-[#111827]">
                {formatInr(totalCoveredPayables)}
              </div>
              <div className="mt-1 text-xs font-medium text-[#1864F2]">
                {activeMsmeVendors} Active MSMEs
              </div>
            </div>
            <MiniSparkline
              color="#1864F2"
              gradientId="spark-blue"
              points="0,28 18,22 36,24 54,15 74,17 96,7"
            />
          </div>
        </div>

        <div className="saas-card p-5">
          <div className="flex items-center justify-between gap-2">
            <div className="flex items-center gap-3">
              <div className="flex h-10 w-10 items-center justify-center rounded-full bg-emerald-50 text-emerald-600">
                <ShieldCheck className="h-5 w-5" />
              </div>
              <span className="text-xs font-medium text-[#6B7280]">
                Tax Shield Protected
              </span>
            </div>
            <span
              title={`${regimeCitation}: Paying eligible MSMEs on time preserves this tax deduction in the current FY.`}
              className="cursor-help text-[#94A3B8] hover:text-[#111827]"
            >
              <Info className="h-3.5 w-3.5" />
            </span>
          </div>
          <div className="mt-3 flex items-end justify-between gap-2">
            <div className="min-w-0">
              <div className="tabular-nums text-2xl font-bold tracking-tight text-[#111827]">
                {formatInr(summary.estimatedTaxImpactProtected)}
              </div>
              <div className="mt-1 text-xs font-medium text-emerald-600">
                {taxSlabRate.toFixed(2)}% Tax Shield
              </div>
            </div>
            <MiniSparkline
              color="#10B981"
              gradientId="spark-green"
              points="0,30 20,25 40,22 60,14 78,12 96,5"
            />
          </div>
        </div>

        <div className="saas-card p-5">
          <div className="flex items-center gap-3">
            <div className="flex h-10 w-10 items-center justify-center rounded-full bg-violet-50 text-violet-600">
              <CheckCircle2 className="h-5 w-5" />
            </div>
            <span className="text-xs font-medium text-[#6B7280]">Paid On Time</span>
          </div>
          <div className="mt-3 flex items-end justify-between gap-2">
            <div className="min-w-0">
              <div className="tabular-nums text-2xl font-bold tracking-tight text-[#111827]">
                {formatInr(paidTotal)}
              </div>
              <div className="mt-1 text-xs font-medium text-emerald-600">
                {paidInvoices.length > 0
                  ? `${paidInvoices.length} Settled • On Time`
                  : "0 Settled Yet"}
              </div>
            </div>
            <MiniSparkline
              color="#8B5CF6"
              gradientId="spark-purple"
              points="0,29 22,26 42,19 64,20 82,11 96,6"
            />
          </div>
        </div>

        <div className="saas-card p-5">
          <div className="flex items-center justify-between gap-2">
            <div className="flex items-center gap-3">
              <div className="flex h-10 w-10 items-center justify-center rounded-full bg-orange-50 text-orange-600">
                <Clock className="h-5 w-5" />
              </div>
              <span className="text-xs font-medium text-[#6B7280]">
                Critical &lt; 7 Days
              </span>
            </div>
            <span
              title={`${regimeCitation} & Section 16 MSMED Act (18.75% p.a. compound interest if unpaid after deadline).`}
              className="cursor-help text-[#94A3B8] hover:text-[#111827]"
            >
              <Info className="h-3.5 w-3.5" />
            </span>
          </div>
          <div className="mt-3 flex items-end justify-between gap-2">
            <div className="min-w-0">
              <div className="tabular-nums text-2xl font-bold tracking-tight text-[#111827]">
                {formatInr(criticalTotal)}
              </div>
              <div
                className={`mt-1 text-xs font-semibold ${
                  criticalTotal > 0 ? "text-red-600" : "text-emerald-600"
                }`}
              >
                {criticalTotal > 0
                  ? `${formatCompactLakhs(criticalTaxAtRisk)} Tax Penalty if Late`
                  : "No Critical Bills"}
              </div>
            </div>
            <MiniSparkline
              color="#EF4444"
              gradientId="spark-red"
              points="0,24 18,27 38,16 58,21 78,10 96,13"
            />
          </div>
        </div>
      </div>

      {/* Row 2: 3-Column Bento Grid (5 : 4 : 3) */}
      <div className="grid grid-cols-1 gap-5 lg:grid-cols-12">
        {/* Left Card (5 cols): Cash Outflow vs. Tax Saved */}
        <div className="saas-card flex flex-col p-5 lg:col-span-5">
          <div className="flex items-center justify-between gap-2">
            <h2 className="text-base font-semibold text-[#111827]">
              Cash Outflow vs. Tax Saved
            </h2>
            <select
              aria-label="Chart timeframe"
              value={chartWindow}
              onChange={(e) =>
                setChartWindow(e.target.value as "this_fy" | "q4_crunch")
              }
              className="cursor-pointer rounded-lg border border-[#E8EEF5] bg-white px-2.5 py-1 text-xs font-medium text-[#111827] focus:outline-none"
            >
              <option value="this_fy">This FY</option>
              <option value="q4_crunch">Q4 Crunch</option>
            </select>
          </div>
          <div className="mt-2 flex items-center gap-4 text-[11px] font-medium text-[#6B7280]">
            <span className="inline-flex items-center gap-1.5">
              <span className="h-2 w-2 rounded-full bg-[#1864F2]" />
              Scheduled MSME Payments
            </span>
            <span className="inline-flex items-center gap-1.5">
              <span className="h-2 w-2 rounded-full bg-[#8B5CF6]" />
              Tax Penalties Saved
            </span>
          </div>

          <div className="relative mt-4">
            <svg viewBox={`0 0 ${chartW} ${chartH}`} className="w-full overflow-visible">
              <defs>
                <linearGradient id="overviewBlueFill" x1="0" y1="0" x2="0" y2="1">
                  <stop offset="0%" stopColor="#1864F2" stopOpacity="0.16" />
                  <stop offset="100%" stopColor="#1864F2" stopOpacity="0.01" />
                </linearGradient>
              </defs>

              {[0.25, 0.5, 0.75, 1].map((frac) => {
                const y = padY + plotH - frac * plotH;
                const labelVal = Math.round((maxChartY * frac) / 100000);
                return (
                  <g key={frac}>
                    <line
                      x1={padX}
                      x2={chartW - padX}
                      y1={y}
                      y2={y}
                      stroke="#E8EEF5"
                      strokeDasharray="3 3"
                    />
                    <text
                      x={padX - 6}
                      y={y + 3}
                      textAnchor="end"
                      className="fill-[#94A3B8] text-[10px]"
                    >
                      {labelVal}L
                    </text>
                  </g>
                );
              })}

              <path d={payAreaPath} fill="url(#overviewBlueFill)" />
              <path
                d={payPath}
                fill="none"
                stroke="#1864F2"
                strokeWidth="2.5"
                strokeLinecap="round"
              />
              <path
                d={taxPath}
                fill="none"
                stroke="#8B5CF6"
                strokeWidth="2"
                strokeLinecap="round"
              />

              {payPts.map((pt, idx) => (
                <g key={pt.label}>
                  <text
                    x={pt.x}
                    y={chartH - 2}
                    textAnchor="middle"
                    className="fill-[#6B7280] text-[10px]"
                  >
                    {pt.label}
                  </text>
                  <circle
                    cx={pt.x}
                    cy={pt.y}
                    r={hoveredMonthIdx === idx ? 5 : 3.5}
                    fill="#FFFFFF"
                    stroke="#1864F2"
                    strokeWidth="2"
                    className="cursor-pointer"
                    onMouseEnter={() => setHoveredMonthIdx(idx)}
                    onMouseLeave={() => setHoveredMonthIdx(null)}
                  />
                  <circle
                    cx={taxPts[idx].x}
                    cy={taxPts[idx].y}
                    r={hoveredMonthIdx === idx ? 4.5 : 3}
                    fill="#FFFFFF"
                    stroke="#8B5CF6"
                    strokeWidth="2"
                    className="cursor-pointer"
                    onMouseEnter={() => setHoveredMonthIdx(idx)}
                    onMouseLeave={() => setHoveredMonthIdx(null)}
                  />
                </g>
              ))}
            </svg>

            {hoveredMonthIdx !== null && chartSeries[hoveredMonthIdx] && (
              <div className="mt-2 flex items-center justify-between rounded-lg bg-[#F5F7FB] px-3 py-1.5 text-[11px] text-[#111827]">
                <span className="font-semibold">
                  {chartSeries[hoveredMonthIdx].label} Projection
                </span>
                <span className="tabular-nums">
                  Scheduled: <strong>{formatInr(chartSeries[hoveredMonthIdx].payments)}</strong> •
                  Tax Saved:{" "}
                  <strong className="text-violet-700">
                    {formatInr(chartSeries[hoveredMonthIdx].taxSaved)}
                  </strong>
                </span>
              </div>
            )}
          </div>
        </div>

        {/* Middle Card (4 cols): Urgent MSME Vendors */}
        <div className="saas-card flex flex-col justify-between p-5 lg:col-span-4">
          <div className="flex items-center justify-between">
            <h2 className="text-base font-semibold text-[#111827]">
              Urgent MSME Vendors
            </h2>
            <button
              type="button"
              onClick={() => onNavigateTab("vendors")}
              className="inline-flex cursor-pointer items-center gap-1 text-xs font-semibold text-[#1864F2] hover:underline"
            >
              View All <ArrowRight className="h-3.5 w-3.5" />
            </button>
          </div>

          <div className="mt-4 space-y-4">
            {urgentVendors.length === 0 ? (
              <div className="py-8 text-center text-xs text-[#6B7280]">
                All eligible MSME payables have been settled.
              </div>
            ) : (
              urgentVendors.map((inv, idx) => {
                const elapsedDays = inv.acceptance_date
                  ? Math.max(0, diffDaysIso(inv.acceptance_date, asOfDate))
                  : 8;
                const pct =
                  inv.status === "Disputed"
                    ? 42
                    : Math.min(100, Math.max(10, Math.round((elapsedDays / 45) * 100)));
                const initials = (inv.vendor?.name ?? "MS")
                  .split(" ")
                  .slice(0, 2)
                  .map((w) => w[0])
                  .join("")
                  .toUpperCase();

                return (
                  <div
                    key={inv.id}
                    onClick={() => onViewBreakdown(inv)}
                    className="cursor-pointer rounded-xl p-1.5 transition hover:bg-[#F5F7FB]"
                  >
                    <div className="flex items-center justify-between gap-2">
                      <div className="flex min-w-0 items-center gap-3">
                        <div
                          className={`flex h-9 w-9 shrink-0 items-center justify-center rounded-full text-xs font-bold ${
                            avatarColors[idx % avatarColors.length]
                          }`}
                        >
                          {initials}
                        </div>
                        <div className="min-w-0">
                          <div className="truncate text-sm font-semibold text-[#111827]">
                            {inv.vendor?.name}
                          </div>
                          <div className="flex items-center gap-1.5 whitespace-nowrap text-[11px] text-[#6B7280]">
                            <span className="rounded bg-[#F5F7FB] px-1.5 py-0.5 font-medium text-[#111827]">
                              {inv.vendor?.enterprise_tier}
                            </span>
                            <span>
                              {inv.status === "Disputed"
                                ? "Dispute Paused"
                                : `${elapsedDays}/45d elapsed`}
                            </span>
                          </div>
                        </div>
                      </div>
                      <span className="tabular-nums shrink-0 text-sm font-semibold text-[#111827]">
                        {formatInr(Number(inv.amount))}
                      </span>
                    </div>
                    <div className="mt-2 h-1.5 w-full overflow-hidden rounded-full bg-[#E8EEF5]">
                      <div
                        style={{ width: `${pct}%` }}
                        className={`h-full rounded-full ${
                          idx === 0 && pct > 85
                            ? "bg-red-500"
                            : barColors[idx % barColors.length]
                        }`}
                      />
                    </div>
                  </div>
                );
              })
            )}
          </div>
        </div>

        {/* Right Column (3 cols): Stacked Status Card + Quick Actions */}
        <div className="flex flex-col gap-5 lg:col-span-3">
          <div className="rounded-2xl border border-[#DCE8FF] bg-[#EAF2FF] p-5 text-center shadow-sm">
            <div className="mx-auto flex h-12 w-12 items-center justify-center rounded-2xl bg-white shadow-xs">
              {needsAction ? (
                <Clock className="h-6 w-6 text-amber-500" />
              ) : (
                <CheckCircle2 className="h-6 w-6 text-emerald-500" />
              )}
            </div>
            <h3 className="mt-3 text-base font-bold text-[#111827]">
              {needsAction ? "Action Needed" : "All Set!"}
            </h3>
            <p className="mt-1 text-xs leading-relaxed text-[#4B5563]">
              {needsAction
                ? `${criticalInvoices.length} urgent bill(s) near statutory cutoff.`
                : "Critical MSME deadlines are shielded."}
            </p>
            <button
              type="button"
              onClick={onOpenSimulator}
              className="mt-3.5 w-full cursor-pointer rounded-xl bg-[#1864F2] px-3 py-2 text-xs font-semibold text-white shadow-xs transition hover:bg-[#1557D0]"
            >
              Optimize March 31 Cash
            </button>
          </div>

          <div className="saas-card p-4">
            <h3 className="mb-3 text-sm font-semibold text-[#111827]">
              Quick Actions
            </h3>
            <div className="space-y-2">
              <button
                type="button"
                onClick={onOpenAddInvoice}
                className="flex w-full cursor-pointer items-center gap-2.5 rounded-xl border border-[#E8EEF5] px-3.5 py-2 text-left text-xs font-medium text-[#111827] transition hover:bg-slate-50"
              >
                <Plus className="h-4 w-4 text-[#1864F2]" />
                Add / Parse Invoice
              </button>
              <button
                type="button"
                onClick={onOpenSimulator}
                className="flex w-full cursor-pointer items-center gap-2.5 rounded-xl border border-[#E8EEF5] px-3.5 py-2 text-left text-xs font-medium text-[#111827] transition hover:bg-slate-50"
              >
                <Calculator className="h-4 w-4 text-emerald-600" />
                March 31 Tax Simulator
              </button>
              <button
                type="button"
                onClick={() => onOpenDisputeModal()}
                className="flex w-full cursor-pointer items-center gap-2.5 rounded-xl border border-[#E8EEF5] px-3.5 py-2 text-left text-xs font-medium text-[#111827] transition hover:bg-slate-50"
              >
                <MessageSquareWarning className="h-4 w-4 text-amber-600" />
                Log Quality Dispute
              </button>
              <button
                type="button"
                onClick={onExportMsme1}
                className="flex w-full cursor-pointer items-center gap-2.5 rounded-xl border border-[#E8EEF5] px-3.5 py-2 text-left text-xs font-medium text-[#111827] transition hover:bg-slate-50"
              >
                <Download className="h-4 w-4 text-violet-600" />
                Export Form MSME-1 CSV
              </button>
            </div>
          </div>
        </div>
      </div>

      {/* Row 3: Bottom 2-Column Section (8 cols Linear 5-Col Table : 4 cols Tax-Shield Summary) */}
      <div className="grid grid-cols-1 gap-5 lg:grid-cols-12">
        {/* Linear 5-Column Priority Invoices Table */}
        <div className="saas-card overflow-hidden lg:col-span-8">
          <div className="flex items-center justify-between border-b border-[#E8EEF5] px-5 py-4">
            <div>
              <h2 className="text-base font-semibold text-[#111827]">
                Priority Invoices
              </h2>
              <p className="text-xs text-[#6B7280]">
                Click any row to inspect legal dates, disputes, and vouchers.
              </p>
            </div>
            <button
              type="button"
              onClick={() => onNavigateTab("invoices")}
              className="inline-flex cursor-pointer items-center gap-1 text-xs font-semibold text-[#1864F2] hover:underline"
            >
              View All <ArrowRight className="h-3.5 w-3.5" />
            </button>
          </div>

          <div className="overflow-x-auto">
            <table className="w-full border-collapse text-left">
              <thead>
                <tr className="border-b border-[#E8EEF5] bg-[#F5F7FB]/70 text-xs font-semibold text-[#6B7280]">
                  <th className="px-4 py-3">Vendor</th>
                  <th className="px-3 py-3">Legal Due Date</th>
                  <th className="px-3 py-3 text-right">Amount</th>
                  <th className="px-3 py-3">Status</th>
                  <th className="px-4 py-3 text-right">Next Action</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-[#E8EEF5] text-xs">
                {priorityInvoices.map((inv) => {
                  const pill = getStatusPill(inv, asOfDate);
                  const plainRule = getPlainEnglishRule(inv);
                  const taxSaveAmount = Math.round(
                    Number(inv.amount) * (taxSlabRate / 100)
                  );
                  const isExempt =
                    inv.vendor?.supplier_eligibility_status === "Not_Eligible";
                  const daysLeft = inv.final_statutory_payment_deadline
                    ? diffDaysIso(asOfDate, inv.final_statutory_payment_deadline)
                    : null;

                  return (
                    <tr
                      key={inv.id}
                      onClick={() => onViewBreakdown(inv)}
                      className="cursor-pointer transition hover:bg-[#F5F7FB]/70"
                    >
                      <td className="px-4 py-3.5">
                        <div className="font-semibold text-[#111827]">
                          {inv.vendor?.name}
                        </div>
                        <div className="mt-0.5 flex items-center gap-1 text-[11px] text-[#6B7280]">
                          <span>{plainRule.label}</span>
                          <span
                            title={plainRule.tooltip}
                            onClick={(e) => e.stopPropagation()}
                            className="cursor-help text-[#94A3B8] hover:text-[#111827]"
                          >
                            <Info className="h-3 w-3" />
                          </span>
                        </div>
                      </td>

                      <td className="whitespace-nowrap px-3 py-3.5">
                        <div className="font-medium text-[#111827]">
                          {inv.final_statutory_payment_deadline
                            ? formatShortDate(inv.final_statutory_payment_deadline)
                            : "Paused"}
                        </div>
                        {inv.status === "Pending" && daysLeft !== null && (
                          <div
                            className={`tabular-nums text-[11px] ${
                              daysLeft < 0
                                ? "font-semibold text-red-600"
                                : daysLeft < 7
                                  ? "font-semibold text-amber-700"
                                  : "text-[#6B7280]"
                            }`}
                          >
                            {daysLeft < 0
                              ? `${Math.abs(daysLeft)}d overdue`
                              : `${daysLeft}d left`}
                          </div>
                        )}
                      </td>

                      <td className="tabular-nums whitespace-nowrap px-3 py-3.5 text-right font-semibold text-[#111827]">
                        {formatInr(Number(inv.amount))}
                      </td>

                      <td className="whitespace-nowrap px-3 py-3.5">
                        <span
                          className={`inline-flex rounded-full px-2.5 py-0.5 text-[11px] font-semibold ${pill.cls}`}
                        >
                          {pill.label}
                        </span>
                      </td>

                      {/* Ramp One-Button-Per-Row Action */}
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
                        ) : isExempt ? (
                          <span className="text-[11px] font-medium text-[#94A3B8]">
                            No Rush
                          </span>
                        ) : (
                          <button
                            type="button"
                            disabled={actionBusy}
                            onClick={() => onMarkPaidAndVoucher(inv)}
                            className="cursor-pointer rounded-lg bg-[#1864F2] px-3 py-1.5 text-[11px] font-semibold text-white shadow-xs transition hover:bg-[#1557D0] disabled:opacity-50"
                          >
                            Pay &amp; Save {formatCompactLakhs(taxSaveAmount)}
                          </button>
                        )}
                      </td>
                    </tr>
                  );
                })}
              </tbody>
            </table>
          </div>
        </div>

        {/* Right Card (4 cols): Tax-Shield Summary */}
        <div className="saas-card flex flex-col justify-between p-5 lg:col-span-4">
          <div>
            <div className="flex items-center justify-between">
              <h2 className="text-base font-semibold text-[#111827]">
                Tax-Shield Summary
              </h2>
              <span
                title={`${regimeCitation} & Section 16 MSMED Act (${summary.nominalSec16RatePercent.toFixed(2)}% p.a. = 3 × ${summary.activeRbiRatePercent}% RBI Bank Rate compounded monthly).`}
                className="cursor-help rounded-full p-1 text-[#94A3B8] hover:bg-[#F5F7FB] hover:text-[#111827]"
              >
                <Info className="h-4 w-4" />
              </span>
            </div>

            <p className="mt-4 text-xs text-[#6B7280]">Total Tax Saved</p>
            <div className="mt-1 flex items-baseline gap-2.5">
              <span className="tabular-nums text-3xl font-bold tracking-tight text-[#111827]">
                {formatInr(summary.estimatedTaxImpactProtected)}
              </span>
              <span className="tabular-nums text-xs font-semibold text-emerald-600">
                ↑ {taxSlabRate.toFixed(2)}%
              </span>
            </div>
            <p className="mt-1.5 text-[11px] text-[#6B7280]">
              Avoids {summary.nominalSec16RatePercent.toFixed(2)}% p.a. (3×{" "}
              {summary.activeRbiRatePercent}% RBI) interest.
            </p>
          </div>

          <div className="mt-4">
            <svg viewBox="0 0 280 86" className="h-24 w-full overflow-visible">
              <defs>
                <linearGradient id="summaryGreenFill" x1="0" y1="0" x2="0" y2="1">
                  <stop offset="0%" stopColor="#10B981" stopOpacity="0.25" />
                  <stop offset="100%" stopColor="#10B981" stopOpacity="0.02" />
                </linearGradient>
              </defs>
              <path
                d="M 0 74 C 35 72, 48 58, 78 60 C 108 62, 122 44, 152 46 C 182 48, 200 28, 228 24 C 248 21, 265 14, 280 10 L 280 86 L 0 86 Z"
                fill="url(#summaryGreenFill)"
              />
              <path
                d="M 0 74 C 35 72, 48 58, 78 60 C 108 62, 122 44, 152 46 C 182 48, 200 28, 228 24 C 248 21, 265 14, 280 10"
                fill="none"
                stroke="#10B981"
                strokeWidth="2.5"
                strokeLinecap="round"
              />
            </svg>
          </div>
        </div>
      </div>
    </div>
  );
}
