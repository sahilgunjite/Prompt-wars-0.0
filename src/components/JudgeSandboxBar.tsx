"use client";

import { RotateCcw, ShieldCheck, Sparkles } from "lucide-react";

interface JudgeSandboxBarProps {
  isSandboxActive: boolean;
  isBusy: boolean;
  onLaunchSandbox: () => void;
  onResetSandbox: () => void;
}

export function JudgeSandboxBar({
  isSandboxActive,
  isBusy,
  onLaunchSandbox,
  onResetSandbox,
}: JudgeSandboxBarProps) {
  if (!isSandboxActive) {
    return (
      <div className="flex items-center gap-2">
        <span className="hidden items-center rounded-full border border-[#E3E8EE] bg-[#F6F9FC] px-2.5 py-1 text-xs font-medium text-[#425466] sm:inline-flex">
          Read-Only Demo
        </span>
        <button
          type="button"
          onClick={onLaunchSandbox}
          disabled={isBusy}
          className="inline-flex cursor-pointer items-center gap-1.5 rounded-full border border-[#635BFF]/30 bg-[#635BFF]/10 px-3 py-1.5 text-xs font-semibold text-[#635BFF] transition hover:bg-[#635BFF]/15 disabled:cursor-not-allowed disabled:opacity-60"
        >
          <Sparkles className="h-3.5 w-3.5" />
          {isBusy ? "Creating Sandbox..." : "Launch Editable Judge Demo (1-Click)"}
        </button>
      </div>
    );
  }

  return (
    <div className="flex flex-wrap items-center gap-2">
      <span className="inline-flex items-center gap-1.5 rounded-full border border-emerald-200 bg-emerald-50 px-3 py-1 text-xs font-semibold text-emerald-800">
        <ShieldCheck className="h-3.5 w-3.5 text-emerald-600" />
        Judge Sandbox Active (Isolated RLS)
      </span>
      <button
        type="button"
        onClick={onResetSandbox}
        disabled={isBusy}
        className="inline-flex cursor-pointer items-center gap-1.5 rounded-md border border-[#E3E8EE] bg-white px-2.5 py-1 text-xs font-medium text-[#425466] transition hover:bg-[#F6F9FC] hover:text-[#0A2540] disabled:cursor-not-allowed disabled:opacity-60"
      >
        <RotateCcw className="h-3.5 w-3.5" />
        {isBusy ? "Resetting..." : "Reset Demo"}
      </button>
    </div>
  );
}
