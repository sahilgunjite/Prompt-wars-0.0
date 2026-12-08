"use client";

import { useEffect, useRef } from "react";
import { Bell, Calendar, ChevronDown, Loader2, Menu, Search } from "lucide-react";
import type { TaxRegime } from "@/lib/types";

interface TopBarProps {
  searchQuery: string;
  onSearchChange: (value: string) => void;
  taxRegime: TaxRegime;
  onTaxRegimeChange: (regime: TaxRegime) => void;
  alertCount: number;
  alertSending?: boolean;
  onTriggerBellAlerts: () => void;
  isSandboxActive: boolean;
  companyName: string;
  onOpenMobileNav: () => void;
}

export function TopBar({
  searchQuery,
  onSearchChange,
  taxRegime,
  onTaxRegimeChange,
  alertCount,
  alertSending = false,
  onTriggerBellAlerts,
  isSandboxActive,
  companyName,
  onOpenMobileNav,
}: TopBarProps) {
  const inputRef = useRef<HTMLInputElement>(null);

  useEffect(() => {
    const onKeyDown = (e: KeyboardEvent) => {
      if ((e.metaKey || e.ctrlKey) && e.key.toLowerCase() === "k") {
        e.preventDefault();
        inputRef.current?.focus();
      }
    };
    window.addEventListener("keydown", onKeyDown);
    return () => window.removeEventListener("keydown", onKeyDown);
  }, []);

  return (
    <header className="no-print sticky top-0 z-30 border-b border-[#E8EEF5] bg-white">
      <div className="flex min-h-16 flex-wrap items-center justify-between gap-2.5 px-3 py-2 sm:flex-nowrap sm:gap-3 sm:px-6 lg:px-8">
        {/* Left: Mobile Menu + Search Input */}
        <div className="flex min-w-0 flex-1 items-center gap-2.5 sm:gap-3">
          <button
            type="button"
            onClick={onOpenMobileNav}
            aria-label="Open navigation menu"
            className="shrink-0 cursor-pointer rounded-xl border border-[#E8EEF5] p-2 text-[#6B7280] hover:bg-[#F5F7FB] hover:text-[#111827] lg:hidden"
          >
            <Menu className="h-5 w-5" />
          </button>

          <div className="relative min-w-0 w-full max-w-md">
            <Search className="pointer-events-none absolute left-3.5 top-1/2 h-4 w-4 -translate-y-1/2 text-[#94A3B8]" />
            <input
              ref={inputRef}
              type="search"
              value={searchQuery}
              onChange={(e) => onSearchChange(e.target.value)}
              placeholder="Search vendor, invoice #, or Udyam..."
              className="w-full min-w-0 rounded-xl border border-[#E8EEF5] bg-[#F5F7FB] py-2 pl-10 pr-3 text-xs text-[#111827] placeholder-[#94A3B8] transition focus:border-[#1864F2] focus:bg-white focus:outline-none sm:pr-16 [&::-webkit-search-cancel-button]:hidden"
            />
            <span className="pointer-events-none absolute right-3 top-1/2 hidden -translate-y-1/2 rounded-md border border-[#E8EEF5] bg-white px-1.5 py-0.5 font-mono text-[10px] font-medium text-[#6B7280] sm:inline-block">
              ⌘ + K
            </span>
          </div>
        </div>

        {/* Right: Regime Pill, Notification Bell, Profile */}
        <div className="flex shrink-0 items-center gap-2 sm:gap-3">
          <div className="relative hidden md:block">
            <Calendar className="pointer-events-none absolute left-3 top-1/2 h-3.5 w-3.5 -translate-y-1/2 text-[#6B7280]" />
            <select
              aria-label="Select tax regime"
              value={taxRegime}
              onChange={(e) => onTaxRegimeChange(e.target.value as TaxRegime)}
              className="max-w-[215px] cursor-pointer appearance-none truncate rounded-xl border border-[#E8EEF5] bg-white py-1.5 pl-8 pr-7 text-xs font-medium text-[#111827] transition hover:bg-[#F5F7FB] focus:border-[#1864F2] focus:outline-none"
            >
              <option value="ITA_2025_37_2_G">FY 2026–27 (Sec 37(2)(g))</option>
              <option value="ITA_1961_43BH">FY 2025–26 (Sec 43B(h))</option>
            </select>
            <ChevronDown className="pointer-events-none absolute right-2.5 top-1/2 h-3.5 w-3.5 -translate-y-1/2 text-[#6B7280]" />
          </div>

          <button
            type="button"
            disabled={alertSending}
            onClick={onTriggerBellAlerts}
            aria-label="Send deadline alerts"
            title="Click to dispatch due-date alerts via Brevo (/api/send-alerts)"
            className="relative cursor-pointer rounded-xl border border-[#E8EEF5] bg-white p-2 text-[#4B5563] transition hover:bg-[#F5F7FB] hover:text-[#111827] disabled:opacity-60"
          >
            {alertSending ? (
              <Loader2 className="h-4 w-4 animate-spin text-[#1864F2]" />
            ) : (
              <Bell className="h-4 w-4" />
            )}
            {alertCount > 0 && (
              <span className="tabular-nums absolute -right-1 -top-1 flex h-4 min-w-[16px] items-center justify-center rounded-full bg-[#EF4444] px-1 text-[10px] font-bold text-white ring-2 ring-white">
                {alertCount}
              </span>
            )}
          </button>

          <div className="flex items-center gap-2 pl-0.5 sm:gap-2.5 sm:pl-1">
            <div
              className={`flex h-8 w-8 shrink-0 items-center justify-center rounded-full text-xs font-bold text-white ${
                isSandboxActive ? "bg-emerald-600" : "bg-[#1864F2]"
              }`}
            >
              {isSandboxActive ? "JS" : "SM"}
            </div>
            <div className="hidden text-left xl:block">
              <div className="text-xs font-semibold leading-tight text-[#111827]">
                {isSandboxActive ? "Judge Sandbox" : "Read-Only Preview"}
              </div>
              <div className="max-w-[150px] truncate text-[11px] text-[#6B7280]">
                {companyName.replace(" (Demo)", "").replace(" (Judge Sandbox)", "")}
              </div>
            </div>
          </div>
        </div>
      </div>

      {/* Compact Tax Regime Switcher on Mobile & Small Tablet (< 768px) */}
      <div className="border-t border-[#E8EEF5] bg-[#F5F7FB]/60 px-4 py-1.5 md:hidden">
        <div className="relative flex items-center">
          <Calendar className="pointer-events-none absolute left-2.5 h-3.5 w-3.5 text-[#6B7280]" />
          <select
            aria-label="Select tax regime mobile"
            value={taxRegime}
            onChange={(e) => onTaxRegimeChange(e.target.value as TaxRegime)}
            className="w-full cursor-pointer appearance-none rounded-lg border border-[#E8EEF5] bg-white py-1 pl-8 pr-7 text-xs font-medium text-[#111827] focus:border-[#1864F2] focus:outline-none"
          >
            <option value="ITA_2025_37_2_G">FY 2026–27 (Sec 37(2)(g))</option>
            <option value="ITA_1961_43BH">FY 2025–26 (Sec 43B(h))</option>
          </select>
          <ChevronDown className="pointer-events-none absolute right-2.5 h-3.5 w-3.5 text-[#6B7280]" />
        </div>
      </div>
    </header>
  );
}
