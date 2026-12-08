"use client";

import {
  AlertTriangle,
  ExternalLink,
  Info,
  ShieldCheck,
  TrendingUp,
  Wallet,
} from "lucide-react";
import type { ArbitrageSummary } from "@/lib/arbitrage";
import { DEFAULT_DEMO_AS_OF_DATE } from "@/lib/arbitrage";
import { formatInr, formatShortDate } from "@/lib/formatters";
import type { TaxRegime } from "@/lib/types";

interface LiquidityOptimizerProps {
  availableCashBudget: number;
  taxSlabRate: number;
  taxRegime: TaxRegime;
  rbiOverrideRate: number | null;
  asOfDate: string;
  summary: ArbitrageSummary;
  onChangeBudget: (val: number) => void;
  onChangeTaxRate: (val: number) => void;
  onChangeTaxRegime: (regime: TaxRegime) => void;
  onChangeRbiOverride: (val: number | null) => void;
  onChangeAsOfDate: (isoDate: string) => void;
}

export function LiquidityOptimizer({
  availableCashBudget,
  taxSlabRate,
  taxRegime,
  rbiOverrideRate,
  asOfDate,
  summary,
  onChangeBudget,
  onChangeTaxRate,
  onChangeTaxRegime,
  onChangeRbiOverride,
  onChangeAsOfDate,
}: LiquidityOptimizerProps) {
  const maxSlider = Math.max(2500000, availableCashBudget);

  const totalBarDenom = Math.max(1, summary.totalPayables);
  const payNowAmt = summary.cashAllocated;

  // Derive exact rupee totals per segment from summary + allocations
  const taxFactor = taxSlabRate > 0 ? taxSlabRate / 100 : 0.25168;
  const unfundedPrincipal = Math.round(summary.unfundedTaxExposure / taxFactor);
  const disputedAndPendingPrincipal = Math.max(0, summary.workingCapitalPreserved);

  const pctPayNow = Math.min(100, (payNowAmt / totalBarDenom) * 100);
  const pctUnfunded = Math.min(
    100 - pctPayNow,
    (unfundedPrincipal / totalBarDenom) * 100
  );
  const pctPreserved = Math.max(0, 100 - pctPayNow - pctUnfunded);

  return (
    <section className="saas-card min-w-0 p-4 sm:p-6">
      <div className="flex flex-col gap-4 border-b border-[#E8EEF5] pb-5 lg:flex-row lg:items-center lg:justify-between">
        <div>
          <div className="flex flex-wrap items-center gap-2">
            <h1 className="text-lg font-bold text-[#111827]">
              Cash-vs-Tax Arbitrage Optimizer (0/1 Knapsack)
            </h1>
            <span className="inline-flex items-center rounded-full bg-[#1864F2]/10 px-2.5 py-0.5 text-[11px] font-semibold text-[#1864F2]">
              Deterministic Sec. 15 / 16 Engine
            </span>
          </div>
          <p className="mt-1 text-xs text-[#425466]">
            Selects the exact non-split subset of eligible MSE invoices due on or before{" "}
            <span className="font-mono font-semibold text-[#0A2540]">
              {summary.fyEndDate}
            </span>{" "}
            to maximize estimated tax deduction protected within available cash.
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-2">
          <div className="flex flex-wrap rounded-lg border border-[#E3E8EE] bg-[#F6F9FC] p-0.5">
            <button
              type="button"
              onClick={() => onChangeTaxRegime("ITA_1961_43BH")}
              className={`cursor-pointer rounded-md px-2.5 py-1 text-xs font-medium transition ${
                taxRegime === "ITA_1961_43BH"
                  ? "bg-white text-[#0A2540] shadow-xs"
                  : "text-[#425466] hover:text-[#0A2540]"
              }`}
            >
              FY 2025–26 • Sec. 43B(h)
            </button>
            <button
              type="button"
              onClick={() => onChangeTaxRegime("ITA_2025_37_2_G")}
              className={`cursor-pointer rounded-md px-2.5 py-1 text-xs font-medium transition ${
                taxRegime === "ITA_2025_37_2_G"
                  ? "bg-white text-[#0A2540] shadow-xs"
                  : "text-[#425466] hover:text-[#0A2540]"
              }`}
            >
              FY 2026–27+ • Sec. 37(2)(g)
            </button>
          </div>

          <div className="flex w-full items-center justify-between gap-1.5 rounded-lg border border-[#E3E8EE] bg-white px-2.5 py-1 sm:w-auto sm:justify-start">
            <label
              htmlFor="as-of-date"
              className="text-[11px] font-medium text-[#697386]"
            >
              As-Of:
            </label>
            <input
              id="as-of-date"
              type="date"
              value={asOfDate}
              onChange={(e) => {
                if (e.target.value) onChangeAsOfDate(e.target.value);
              }}
              className="font-mono text-xs text-[#0A2540] focus:outline-none"
            />
            {asOfDate !== DEFAULT_DEMO_AS_OF_DATE && (
              <button
                type="button"
                onClick={() => onChangeAsOfDate(DEFAULT_DEMO_AS_OF_DATE)}
                className="cursor-pointer text-[11px] font-medium text-[#635BFF] hover:underline"
              >
                Demo Crunch
              </button>
            )}
          </div>
        </div>
      </div>

      {/* Controls Grid */}
      <div className="mt-5 grid grid-cols-1 gap-4 md:grid-cols-2 xl:grid-cols-12">
        <div className="min-w-0 rounded-lg border border-[#E3E8EE] bg-[#F6F9FC]/60 p-4 md:col-span-2 xl:col-span-5">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <label
              htmlFor="cash-budget-input"
              className="text-xs font-semibold text-[#0A2540]"
            >
              Available Cash Before {formatShortDate(summary.fyEndDate)}
            </label>
            <span className="tabular-nums font-mono text-sm font-semibold text-[#635BFF]">
              {formatInr(availableCashBudget)}
            </span>
          </div>
          <input
            type="range"
            aria-label="Available cash budget slider"
            min={0}
            max={maxSlider}
            step={25000}
            value={Math.min(maxSlider, availableCashBudget)}
            onChange={(e) => onChangeBudget(Number(e.target.value))}
            className="mt-3 h-2 w-full cursor-pointer accent-[#1864F2]"
          />
          <div className="mt-3 flex flex-wrap items-center justify-between gap-2">
            <div className="flex items-center gap-1.5">
              <span className="text-xs text-[#697386]">₹</span>
              <input
                id="cash-budget-input"
                type="number"
                min={0}
                step={10000}
                value={availableCashBudget}
                onChange={(e) => onChangeBudget(Math.max(0, Number(e.target.value) || 0))}
                className="tabular-nums w-36 rounded-md border border-[#E3E8EE] bg-white px-2.5 py-1 font-mono text-xs text-[#0A2540] focus:border-[#635BFF] focus:outline-none"
              />
            </div>
            <div className="flex flex-wrap items-center gap-1.5">
              <button
                type="button"
                onClick={() => onChangeBudget(500000)}
                className={`cursor-pointer rounded-full border px-2.5 py-0.5 text-[11px] font-medium transition ${
                  availableCashBudget === 500000
                    ? "border-[#1864F2] bg-[#1864F2]/10 text-[#1864F2]"
                    : "border-[#E8EEF5] bg-white text-[#4B5563] hover:text-[#111827]"
                }`}
              >
                ₹5L Tight Cash
              </button>
              <button
                type="button"
                onClick={() => onChangeBudget(1300000)}
                className={`cursor-pointer rounded-full border px-2.5 py-0.5 text-[11px] font-medium transition ${
                  availableCashBudget === 1300000
                    ? "border-[#1864F2] bg-[#1864F2]/10 text-[#1864F2]"
                    : "border-[#E8EEF5] bg-white text-[#4B5563] hover:text-[#111827]"
                }`}
              >
                ₹13L Moderate Cash
              </button>
              <button
                type="button"
                onClick={() => onChangeBudget(2500000)}
                className={`cursor-pointer rounded-full border px-2.5 py-0.5 text-[11px] font-medium transition ${
                  availableCashBudget === 2500000
                    ? "border-[#1864F2] bg-[#1864F2]/10 text-[#1864F2]"
                    : "border-[#E8EEF5] bg-white text-[#4B5563] hover:text-[#111827]"
                }`}
              >
                ₹25L Full Cash
              </button>
            </div>
          </div>
        </div>

        <div className="min-w-0 rounded-lg border border-[#E3E8EE] bg-[#F6F9FC]/60 p-4 xl:col-span-3">
          <label
            htmlFor="tax-slab-select"
            className="block text-xs font-semibold text-[#0A2540]"
          >
            Corporate / Firm Tax Rate (%)
          </label>
          <select
            id="tax-slab-select"
            value={
              [25.168, 25.17, 31.2, 34.94, 34.944].includes(taxSlabRate)
                ? String(taxSlabRate)
                : "custom"
            }
            onChange={(e) => {
              if (e.target.value !== "custom") {
                onChangeTaxRate(Number(e.target.value));
              }
            }}
            className="mt-2 w-full rounded-md border border-[#E3E8EE] bg-white px-2.5 py-1.5 text-xs text-[#0A2540] focus:border-[#1864F2] focus:outline-none"
          >
            <option value="25.17">25.17% — Domestic Co. (Sec. 115BAA)</option>
            <option value="25.168">25.168% — Exact Sec. 115BAA</option>
            <option value="31.2">31.20% — Partnership / LLP</option>
            <option value="34.94">34.94% — Higher Surcharge Slab</option>
            <option value="custom">Custom Rate</option>
          </select>
          <div className="mt-2.5 flex items-center justify-between gap-2">
            <span className="text-[11px] text-[#697386]">Custom %:</span>
            <input
              type="number"
              aria-label="Custom tax slab percentage"
              min={0}
              max={60}
              step={0.01}
              value={taxSlabRate}
              onChange={(e) =>
                onChangeTaxRate(Math.min(100, Math.max(0, Number(e.target.value) || 0)))
              }
              className="tabular-nums w-24 rounded-md border border-[#E3E8EE] bg-white px-2 py-1 font-mono text-xs text-[#0A2540] focus:border-[#635BFF] focus:outline-none"
            />
          </div>
        </div>

        <div className="min-w-0 rounded-lg border border-[#E3E8EE] bg-[#F6F9FC]/60 p-4 xl:col-span-4">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <label
              htmlFor="rbi-rate-input"
              className="text-xs font-semibold text-[#0A2540]"
            >
              Sec. 16 RBI Bank Rate (%)
            </label>
            {summary.isRbiOverride ? (
              <button
                type="button"
                onClick={() => onChangeRbiOverride(null)}
                className="cursor-pointer text-[11px] font-medium text-[#635BFF] hover:underline"
              >
                Use Official Rate
              </button>
            ) : (
              <a
                href={summary.rateSourceUrl ?? "https://www.rbi.org.in"}
                target="_blank"
                rel="noreferrer"
                className="inline-flex items-center gap-1 text-[11px] font-medium text-[#635BFF] hover:underline"
              >
                RBI ({summary.rateEffectiveFrom ?? "2026-12-04"})
                <ExternalLink className="h-3 w-3" />
              </a>
            )}
          </div>
          <div className="mt-2 flex flex-wrap items-center gap-3">
            <input
              id="rbi-rate-input"
              type="number"
              min={1}
              max={20}
              step={0.25}
              value={rbiOverrideRate ?? summary.activeRbiRatePercent}
              onChange={(e) => {
                const v = Number(e.target.value);
                onChangeRbiOverride(Number.isFinite(v) && v > 0 ? v : null);
              }}
              className="tabular-nums w-24 rounded-md border border-[#E3E8EE] bg-white px-2.5 py-1.5 font-mono text-xs font-semibold text-[#0A2540] focus:border-[#635BFF] focus:outline-none"
            />
            <div className="text-[11px] leading-snug text-[#425466]">
              <div>
                3× Nominal:{" "}
                <span className="tabular-nums font-mono font-semibold text-[#0A2540]">
                  {summary.nominalSec16RatePercent.toFixed(2)}% p.a.
                </span>
              </div>
              <div>
                Effective Annualized (monthly rests):{" "}
                <span className="tabular-nums font-mono font-semibold text-[#DF1B41]">
                  {summary.effectiveSec16RatePercent.toFixed(2)}% p.a.
                </span>
              </div>
            </div>
          </div>
        </div>
      </div>

      {/* Segmented Stripe Allocation Bar */}
      <div className="mt-5">
        <div className="mb-2 flex flex-wrap items-center justify-between gap-2 text-xs">
          <span className="font-medium text-[#425466]">
            Pending Payables Allocation ({formatInr(summary.totalPayables)} total pending)
          </span>
          <div className="flex flex-wrap items-center gap-4 text-[11px] text-[#425466]">
            <span className="inline-flex items-center gap-1.5">
              <span className="h-2.5 w-2.5 rounded-xs bg-[#635BFF]" />
              Pay Now ({formatInr(payNowAmt)})
            </span>
            <span className="inline-flex items-center gap-1.5">
              <span className="h-2.5 w-2.5 rounded-xs bg-[#DF1B41]" />
              Unfunded Risk ({formatInr(unfundedPrincipal)})
            </span>
            <span className="inline-flex items-center gap-1.5">
              <span className="h-2.5 w-2.5 rounded-xs bg-[#0E9F6E]" />
              Defer / Disputed / Exempt ({formatInr(disputedAndPendingPrincipal)})
            </span>
          </div>
        </div>
        <div className="flex h-3 w-full overflow-hidden rounded-full bg-[#E3E8EE]">
          <div
            style={{ width: `${pctPayNow}%` }}
            className="bg-[#1864F2] transition-all duration-300"
            title={`Pay Now: ${formatInr(payNowAmt)}`}
          />
          <div
            style={{ width: `${pctUnfunded}%` }}
            className="bg-[#DF1B41] transition-all duration-300"
            title={`Unfunded Risk: ${formatInr(unfundedPrincipal)}`}
          />
          <div
            style={{ width: `${pctPreserved}%` }}
            className="bg-[#0E9F6E] transition-all duration-300"
            title={`Working Capital Preserved: ${formatInr(disputedAndPendingPrincipal)}`}
          />
        </div>
      </div>

      {/* 4 Tabular-Nums KPI Cards */}
      <div className="mt-5 grid grid-cols-1 gap-4 sm:grid-cols-2 xl:grid-cols-4">
        <div className="flex min-w-0 flex-col justify-between rounded-lg border border-[#E3E8EE] bg-white p-4">
          <div className="flex items-center justify-between text-xs font-medium text-[#425466]">
            <span>Estimated Tax Impact Protected</span>
            <ShieldCheck className="h-4 w-4 shrink-0 text-[#635BFF]" />
          </div>
          <p className="tabular-nums mt-2 text-[clamp(1.15rem,1.45vw,1.5rem)] font-semibold tracking-tight text-[#0A2540]">
            {formatInr(summary.estimatedTaxImpactProtected)}
          </p>
          <p className="mt-1 text-[11px] text-[#697386]">
            Timing deduction preserved by funding {formatInr(summary.cashAllocated)} (cash
            left: {formatInr(summary.cashRemaining)}).
          </p>
        </div>

        <div className="flex min-w-0 flex-col justify-between rounded-lg border border-[#E3E8EE] bg-white p-4">
          <div className="flex items-center justify-between text-xs font-medium text-[#425466]">
            <span>Unfunded Tax Exposure</span>
            <AlertTriangle
              className={`h-4 w-4 shrink-0 ${
                summary.unfundedTaxExposure > 0 ? "text-[#DF1B41]" : "text-emerald-600"
              }`}
            />
          </div>
          <p
            className={`tabular-nums mt-2 text-[clamp(1.15rem,1.45vw,1.5rem)] font-semibold tracking-tight ${
              summary.unfundedTaxExposure > 0 ? "text-[#DF1B41]" : "text-emerald-700"
            }`}
          >
            {formatInr(summary.unfundedTaxExposure)}
          </p>
          <p className="mt-1 text-[11px] text-[#697386]">
            Potential tax deduction deferred to payment year if pre-
            {formatShortDate(summary.fyEndDate)} bills remain unpaid.
          </p>
        </div>

        <div className="flex min-w-0 flex-col justify-between rounded-lg border border-[#E3E8EE] bg-white p-4">
          <div className="flex items-center justify-between text-xs font-medium text-[#425466]">
            <span>Working Capital Preserved</span>
            <Wallet className="h-4 w-4 shrink-0 text-[#0E9F6E]" />
          </div>
          <p className="tabular-nums mt-2 text-[clamp(1.15rem,1.45vw,1.5rem)] font-semibold tracking-tight text-[#0A2540]">
            {formatInr(summary.workingCapitalPreserved)}
          </p>
          <p className="mt-1 text-[11px] text-[#697386]">
            Safe-to-defer April/May maturities, disputed Sec. 2(b) bills, and exempt
            suppliers.
          </p>
        </div>

        <div className="flex min-w-0 flex-col justify-between rounded-lg border border-[#E3E8EE] bg-white p-4">
          <div className="flex items-center justify-between text-xs font-medium text-[#425466]">
            <span>Est. Sec. 16 Compound Interest</span>
            <TrendingUp className="h-4 w-4 shrink-0 text-[#D97706]" />
          </div>
          <p className="tabular-nums mt-2 text-[clamp(1.15rem,1.45vw,1.5rem)] font-semibold tracking-tight text-[#0A2540]">
            {formatInr(summary.totalEstimatedInterestExposure)}
          </p>
          <p className="mt-1 text-[11px] text-[#697386]">
            Actual accrued:{" "}
            <span className="tabular-nums font-medium text-[#0A2540]">
              {formatInr(summary.actualAccruedInterestTotal)}
            </span>{" "}
            • +30d projected:{" "}
            <span className="tabular-nums font-medium text-[#0A2540]">
              {formatInr(summary.projectedInterestTotal)}
            </span>
          </p>
        </div>
      </div>

      <div className="mt-4 flex items-start gap-2 rounded-md border border-[#E3E8EE] bg-[#F6F9FC] px-3 py-2 text-[11px] text-[#425466]">
        <Info className="mt-0.5 h-3.5 w-3.5 shrink-0 text-[#635BFF]" />
        <span>
          <strong>Compliance Note:</strong> Tax figures represent timing deferral under{" "}
          {taxRegime === "ITA_1961_43BH" ? "Sec. 43B(h)" : "Sec. 37(2)(g) & Sec. 37(3)"}{" "}
          (not permanent loss), whereas Sec. 16 compound interest is{" "}
          <strong>permanently disallowed under Sec. 23</strong> and is an estimate subject
          to MSEFC review. Demo data is synthetic.
        </span>
      </div>
    </section>
  );
}
