"use client";

import {
  Building2,
  Calculator,
  FileCheck2,
  FileText,
  HelpCircle,
  LayoutDashboard,
  RotateCcw,
  Shield,
  Sparkles,
  X,
} from "lucide-react";

export type NavTab = "dashboard" | "invoices" | "vendors" | "optimizer" | "reports";

interface SidebarNavProps {
  activeTab: NavTab;
  onSelectTab: (tab: NavTab) => void;
  isSandboxActive: boolean;
  sandboxBusy: boolean;
  onLaunchSandbox: () => void;
  onResetSandbox: () => void;
  onOpenLegalGuide: () => void;
  mobileOpen: boolean;
  onCloseMobile: () => void;
}

const NAV_ITEMS: Array<{
  id: NavTab;
  label: string;
  icon: typeof LayoutDashboard;
}> = [
  { id: "dashboard", label: "Dashboard", icon: LayoutDashboard },
  { id: "invoices", label: "Invoices", icon: FileText },
  { id: "vendors", label: "MSME Vendors", icon: Building2 },
  { id: "optimizer", label: "Tax Optimizer", icon: Calculator },
  { id: "reports", label: "Compliance Reports", icon: FileCheck2 },
];

export function SidebarNav({
  activeTab,
  onSelectTab,
  isSandboxActive,
  sandboxBusy,
  onLaunchSandbox,
  onResetSandbox,
  onOpenLegalGuide,
  mobileOpen,
  onCloseMobile,
}: SidebarNavProps) {
  const sidebarContent = (
    <div className="flex h-full w-56 flex-col overflow-y-auto bg-[#162038] px-4 py-5 text-white xl:w-60">
      {/* Logo Row */}
      <div className="flex items-center justify-between px-2 pb-6">
        <div className="flex items-center gap-2.5">
          <div className="flex h-9 w-9 items-center justify-center rounded-xl bg-[#1864F2] shadow-sm shadow-[#1864F2]/40">
            <Shield className="h-5 w-5 text-white" />
          </div>
          <span className="text-lg font-bold tracking-tight text-white">TaxShield</span>
        </div>
        <button
          type="button"
          onClick={onCloseMobile}
          aria-label="Close navigation menu"
          className="cursor-pointer rounded-lg p-1 text-[#94A3B8] hover:bg-white/10 hover:text-white lg:hidden"
        >
          <X className="h-5 w-5" />
        </button>
      </div>

      {/* Primary Nav */}
      <nav className="flex-1 space-y-1.5" aria-label="Main navigation">
        {NAV_ITEMS.map((item) => {
          const Icon = item.icon;
          const isActive = activeTab === item.id;
          return (
            <button
              key={item.id}
              type="button"
              aria-current={isActive ? "page" : undefined}
              onClick={() => {
                onSelectTab(item.id);
                onCloseMobile();
              }}
              className={`flex w-full cursor-pointer items-center gap-3 rounded-xl px-3.5 py-2.5 text-sm font-medium transition ${
                isActive
                  ? "bg-[#1864F2] text-white shadow-sm shadow-[#1864F2]/30"
                  : "text-[#94A3B8] hover:bg-white/5 hover:text-white"
              }`}
            >
              <Icon className="h-4 w-4 shrink-0" />
              <span>{item.label}</span>
            </button>
          );
        })}
      </nav>

      {/* Bottom Judge Demo Sandbox Card */}
      <div className="mt-6 space-y-4">
        <div className="rounded-xl border border-white/10 bg-white/5 p-4">
          <div className="flex items-center justify-between gap-2">
            <div className="flex items-center gap-1.5">
              <Sparkles className="h-4 w-4 text-amber-400" />
              <span className="text-xs font-semibold text-white">Judge Demo Sandbox</span>
            </div>
            {isSandboxActive && (
              <span
                className="h-2 w-2 rounded-full bg-emerald-400"
                title="Isolated RLS Active"
              />
            )}
          </div>
          <p className="mt-1.5 text-[11px] leading-relaxed text-[#94A3B8]">
            {isSandboxActive
              ? "Isolated RLS ledger active. Your edits do not affect other judges."
              : "Test live edits in 1 click without signup."}
          </p>
          {!isSandboxActive ? (
            <button
              type="button"
              disabled={sandboxBusy}
              onClick={onLaunchSandbox}
              className="mt-3 w-full cursor-pointer rounded-lg bg-white px-3 py-2 text-xs font-semibold text-[#162038] transition hover:bg-slate-100 disabled:opacity-60"
            >
              {sandboxBusy ? "Activating..." : "Launch Editable Demo"}
            </button>
          ) : (
            <button
              type="button"
              disabled={sandboxBusy}
              onClick={onResetSandbox}
              className="mt-3 inline-flex w-full cursor-pointer items-center justify-center gap-1.5 rounded-lg bg-white px-3 py-2 text-xs font-semibold text-[#162038] transition hover:bg-slate-100 disabled:opacity-60"
            >
              <RotateCcw className="h-3.5 w-3.5" />
              {sandboxBusy ? "Resetting..." : "Reset Demo Data"}
            </button>
          )}
        </div>

        <button
          type="button"
          onClick={() => {
            onOpenLegalGuide();
            onCloseMobile();
          }}
          className="flex w-full cursor-pointer items-center gap-2.5 px-2 py-1 text-left text-xs text-[#94A3B8] transition hover:text-white"
        >
          <HelpCircle className="h-4 w-4 shrink-0" />
          <div>
            <div className="font-medium text-white/90">Need Help?</div>
            <div className="text-[11px] text-[#94A3B8]">Legal Rules Guide</div>
          </div>
        </button>
      </div>
    </div>
  );

  return (
    <>
      {/* Fixed Desktop Sidebar */}
      <aside className="no-print fixed inset-y-0 left-0 z-40 hidden w-56 lg:block xl:w-60">
        {sidebarContent}
      </aside>

      {/* Mobile Drawer Sidebar */}
      {mobileOpen && (
        <div className="no-print fixed inset-0 z-50 flex lg:hidden">
          <div
            className="fixed inset-0 bg-[#162038]/50 backdrop-blur-[1px]"
            onClick={onCloseMobile}
          />
          <div className="relative z-10 h-full">{sidebarContent}</div>
        </div>
      )}
    </>
  );
}
