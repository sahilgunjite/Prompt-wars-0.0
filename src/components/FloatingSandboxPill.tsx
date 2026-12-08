"use client";

import { RotateCcw, ShieldCheck } from "lucide-react";

interface FloatingSandboxPillProps {
  isSandboxActive: boolean;
  isBusy: boolean;
  onResetDemo: () => void;
}

export function FloatingSandboxPill({
  isSandboxActive,
  isBusy,
  onResetDemo,
}: FloatingSandboxPillProps) {
  if (!isSandboxActive) return null;

  return (
    <div className="no-print fixed bottom-5 left-1/2 z-40 -translate-x-1/2 lg:left-[calc(50%+120px)]">
      <div className="flex items-center gap-3 rounded-full border border-emerald-500/30 bg-[#162038]/95 px-4 py-2 text-xs text-white shadow-xl backdrop-blur">
        <span className="inline-flex items-center gap-1.5 font-semibold text-emerald-300">
          <span className="h-2 w-2 rounded-full bg-emerald-400 animate-pulse" />
          <ShieldCheck className="h-3.5 w-3.5" />
          Judge Sandbox Active
        </span>
        <span className="text-white/30">•</span>
        <span className="hidden text-[#94A3B8] sm:inline">Isolated Session</span>
        <span className="hidden text-white/30 sm:inline">•</span>
        <button
          type="button"
          disabled={isBusy}
          onClick={onResetDemo}
          className="inline-flex cursor-pointer items-center gap-1 rounded-full bg-white/10 px-2.5 py-1 font-semibold text-white transition hover:bg-white/20 disabled:opacity-50"
        >
          <RotateCcw className="h-3 w-3" />
          {isBusy ? "Resetting..." : "Reset Demo"}
        </button>
      </div>
    </div>
  );
}
