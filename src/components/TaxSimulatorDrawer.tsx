"use client";

import { X } from "lucide-react";
import type { ArbitrageSummary } from "@/lib/arbitrage";
import type { Invoice, TaxRegime } from "@/lib/types";
import { LiquidityOptimizer } from "./LiquidityOptimizer";

interface TaxSimulatorDrawerProps {
  isOpen: boolean;
  onClose: () => void;
  invoices: Invoice[];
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

export function TaxSimulatorDrawer({
  isOpen,
  onClose,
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
}: TaxSimulatorDrawerProps) {
  if (!isOpen) return null;

  return (
    <div
      role="dialog"
      aria-modal="true"
      aria-label="March 31 Cash-vs-Tax Arbitrage Simulator"
      className="fixed inset-0 z-50 flex justify-end bg-[#162038]/40 backdrop-blur-[1px]"
    >
      <div className="flex h-full w-full max-w-4xl flex-col bg-[#F5F7FB] shadow-2xl">
        <div className="flex items-center justify-between gap-2 border-b border-[#E8EEF5] bg-white px-4 py-3.5 sm:px-6 sm:py-4">
          <div>
            <h3 className="text-lg font-bold text-[#111827]">
              March 31 Cash-vs-Tax Arbitrage Simulator
            </h3>
            <p className="text-xs text-[#6B7280]">
              Slide your available cash to see the optimal 0/1 Knapsack payment plan.
            </p>
          </div>
          <button
            type="button"
            onClick={onClose}
            aria-label="Close simulator drawer"
            className="cursor-pointer rounded-xl p-1.5 text-[#6B7280] hover:bg-[#F5F7FB] hover:text-[#111827]"
          >
            <X className="h-5 w-5" />
          </button>
        </div>

        <div className="flex-1 overflow-y-auto p-3 sm:p-6">
          <LiquidityOptimizer
            availableCashBudget={availableCashBudget}
            taxSlabRate={taxSlabRate}
            taxRegime={taxRegime}
            rbiOverrideRate={rbiOverrideRate}
            asOfDate={asOfDate}
            summary={summary}
            onChangeBudget={onChangeBudget}
            onChangeTaxRate={onChangeTaxRate}
            onChangeTaxRegime={onChangeTaxRegime}
            onChangeRbiOverride={onChangeRbiOverride}
            onChangeAsOfDate={onChangeAsOfDate}
          />
        </div>
      </div>
    </div>
  );
}
