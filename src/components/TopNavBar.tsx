"use client";

import { Bell, Download, FilePlus2, Scale } from "lucide-react";
import { JudgeSandboxBar } from "./JudgeSandboxBar";
import type { TaxRegime } from "@/lib/types";

interface TopNavBarProps {
  companyName: string;
  taxRegime: TaxRegime;
  isSandboxActive: boolean;
  sandboxBusy: boolean;
  onLaunchSandbox: () => void;
  onResetSandbox: () => void;
  onOpenAlerts: () => void;
  onExportMsme1: () => void;
  onOpenParser: () => void;
}

export function TopNavBar({
  companyName,
  taxRegime,
  isSandboxActive,
  sandboxBusy,
  onLaunchSandbox,
  onResetSandbox,
  onOpenAlerts,
  onExportMsme1,
  onOpenParser,
}: TopNavBarProps) {
  const regimeBadge =
    taxRegime === "ITA_1961_43BH"
      ? "FY 2025–26 • Sec. 43B(h)"
      : "FY 2026–27 • Sec. 37(2)(g)";

  return (
    <header className="no-print sticky top-0 z-30 border-b border-[#E3E8EE] bg-white/95 backdrop-blur">
      <div className="mx-auto flex max-w-7xl flex-col gap-3 px-4 py-3 sm:px-6 lg:flex-row lg:items-center lg:justify-between lg:px-8">
        <div className="flex flex-wrap items-center gap-3">
          <div className="flex items-center gap-2.5">
            <div className="flex h-8 w-8 items-center justify-center rounded-lg bg-[#0A2540] text-white">
              <Scale className="h-4 w-4 text-[#635BFF]" />
            </div>
            <div>
              <div className="flex items-center gap-2">
                <span className="text-sm font-semibold tracking-tight text-[#0A2540]">
                  MSME Tax-Shield Copilot
                </span>
                <span className="rounded bg-[#F6F9FC] px-2 py-0.5 text-[11px] font-medium text-[#425466] ring-1 ring-[#E3E8EE]">
                  {regimeBadge}
                </span>
              </div>
              <p className="text-xs text-[#697386]">{companyName}</p>
            </div>
          </div>

          <div className="lg:ml-3">
            <JudgeSandboxBar
              isSandboxActive={isSandboxActive}
              isBusy={sandboxBusy}
              onLaunchSandbox={onLaunchSandbox}
              onResetSandbox={onResetSandbox}
            />
          </div>
        </div>

        <div className="flex flex-wrap items-center gap-2">
          <button
            type="button"
            onClick={onOpenAlerts}
            className="inline-flex cursor-pointer items-center gap-1.5 rounded-md border border-[#E3E8EE] bg-white px-3 py-1.5 text-xs font-medium text-[#0A2540] transition hover:bg-[#F6F9FC]"
          >
            <Bell className="h-3.5 w-3.5 text-[#425466]" />
            Run Alert Check
          </button>
          <button
            type="button"
            onClick={onExportMsme1}
            className="inline-flex cursor-pointer items-center gap-1.5 rounded-md border border-[#E3E8EE] bg-white px-3 py-1.5 text-xs font-medium text-[#0A2540] transition hover:bg-[#F6F9FC]"
          >
            <Download className="h-3.5 w-3.5 text-[#425466]" />
            Export MSME-1 Draft CSV
          </button>
          <button
            type="button"
            onClick={onOpenParser}
            className="inline-flex cursor-pointer items-center gap-1.5 rounded-md bg-[#635BFF] px-3.5 py-1.5 text-xs font-semibold text-white shadow-xs transition hover:bg-[#5248E5]"
          >
            <FilePlus2 className="h-3.5 w-3.5" />
            + Parse Invoice / PO
          </button>
        </div>
      </div>
    </header>
  );
}
