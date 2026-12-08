"use client";

import dynamic from "next/dynamic";
import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import { AlertTriangle, CheckCircle2, Plus } from "lucide-react";
import { DashboardView } from "@/components/DashboardView";
import { FloatingSandboxPill } from "@/components/FloatingSandboxPill";
import { type NavTab, SidebarNav } from "@/components/SidebarNav";
import { TopBar } from "@/components/TopBar";

const AddInvoiceDrawer = dynamic(
  () => import("@/components/AddInvoiceDrawer").then((m) => m.AddInvoiceDrawer),
  { ssr: false }
);
const AlertPreviewModal = dynamic(
  () => import("@/components/AlertPreviewModal").then((m) => m.AlertPreviewModal),
  { ssr: false }
);
const ComplianceReportsView = dynamic(
  () => import("@/components/ComplianceReportsView").then((m) => m.ComplianceReportsView),
  { ssr: false }
);
const InvoiceAuditDrawer = dynamic(
  () => import("@/components/InvoiceAuditDrawer").then((m) => m.InvoiceAuditDrawer),
  { ssr: false }
);
const InvoiceLedgerTable = dynamic(
  () => import("@/components/InvoiceLedgerTable").then((m) => m.InvoiceLedgerTable),
  { ssr: false }
);
const LiquidityOptimizer = dynamic(
  () => import("@/components/LiquidityOptimizer").then((m) => m.LiquidityOptimizer),
  { ssr: false }
);
const QualityDisputeModal = dynamic(
  () => import("@/components/QualityDisputeModal").then((m) => m.QualityDisputeModal),
  { ssr: false }
);
const TaxSimulatorDrawer = dynamic(
  () => import("@/components/TaxSimulatorDrawer").then((m) => m.TaxSimulatorDrawer),
  { ssr: false }
);
const VendorsView = dynamic(
  () => import("@/components/VendorsView").then((m) => m.VendorsView),
  { ssr: false }
);
import {
  DEFAULT_DEMO_AS_OF_DATE,
  diffDaysIso,
  runLiquidityArbitrage,
} from "@/lib/arbitrage";
import {
  buildForm3CdClause22AuditNote,
  buildFormMsme1Csv,
  triggerTextDownload,
} from "@/lib/exports";
import {
  DEMO_COMPANY_ID,
  ensureJudgeSandbox,
  loadWorkspaceSnapshot,
  resetJudgeSandboxWorkspace,
} from "@/lib/judgeAuth";
import { getSupabaseClient } from "@/lib/supabaseClient";
import type {
  Company,
  Invoice,
  RbiBankRate,
  TaxRegime,
  VerifiedInvoiceSubmission,
} from "@/lib/types";

export default function DashboardPage() {
  const [activeTab, setActiveTab] = useState<NavTab>("dashboard");
  const [mobileNavOpen, setMobileNavOpen] = useState(false);
  const [searchQuery, setSearchQuery] = useState("");
  const [debouncedSearchQuery, setDebouncedSearchQuery] = useState("");

  useEffect(() => {
    const t = setTimeout(() => setDebouncedSearchQuery(searchQuery), 150);
    return () => clearTimeout(t);
  }, [searchQuery]);

  const [company, setCompany] = useState<Company | null>(null);
  const [invoices, setInvoices] = useState<Invoice[]>([]);
  const [rbiRates, setRbiRates] = useState<RbiBankRate[]>([]);
  const [loading, setLoading] = useState(true);
  const [errorBanner, setErrorBanner] = useState<string | null>(null);
  const [toastMsg, setToastMsg] = useState<string | null>(null);

  // Interactive optimizer state
  const [availableCashBudget, setAvailableCashBudget] = useState<number>(1300000);
  const [taxSlabRate, setTaxSlabRate] = useState<number>(25.168);
  const [taxRegime, setTaxRegime] = useState<TaxRegime>("ITA_2025_37_2_G");
  const [rbiOverrideRate, setRbiOverrideRate] = useState<number | null>(null);
  const [asOfDate, setAsOfDate] = useState<string>(DEFAULT_DEMO_AS_OF_DATE);

  // Drawers & Modals
  const [selectedInvoiceId, setSelectedInvoiceId] = useState<string | null>(null);
  const [addDrawerOpen, setAddDrawerOpen] = useState(false);
  const [simulatorDrawerOpen, setSimulatorDrawerOpen] = useState(false);
  const [disputeModalOpen, setDisputeModalOpen] = useState(false);
  const [disputeTargetInvoice, setDisputeTargetInvoice] = useState<Invoice | null>(null);
  const [alertsOpen, setAlertsOpen] = useState(false);
  const [alertSending, setAlertSending] = useState(false);
  const [sandboxBusy, setSandboxBusy] = useState(false);
  const [actionBusy, setActionBusy] = useState(false);
  const toastTimerRef = useRef<ReturnType<typeof setTimeout> | null>(null);

  const showToast = useCallback((msg: string) => {
    setToastMsg(msg);
    if (toastTimerRef.current) {
      clearTimeout(toastTimerRef.current);
    }
    toastTimerRef.current = setTimeout(() => {
      setToastMsg((prev) => (prev === msg ? null : prev));
      toastTimerRef.current = null;
    }, 4500);
  }, []);

  useEffect(() => {
    return () => {
      if (toastTimerRef.current) clearTimeout(toastTimerRef.current);
    };
  }, []);

  const runGuardedAction = useCallback(async (fn: () => Promise<void>) => {
    setErrorBanner(null);
    try {
      await fn();
    } catch (err) {
      setErrorBanner(
        err instanceof Error ? err.message : "Failed to complete workspace action."
      );
    }
  }, []);

  const refreshWorkspace = useCallback(async (targetCompanyId: string) => {
    const snap = await loadWorkspaceSnapshot(targetCompanyId);
    setCompany(snap.company);
    setInvoices(snap.invoices);
    setRbiRates(snap.rbiRates);
    setAvailableCashBudget(Number(snap.company.available_cash_budget));
    setTaxSlabRate(Number(snap.company.tax_slab_rate));
    setTaxRegime(snap.company.tax_regime);
    setRbiOverrideRate(
      snap.company.rbi_bank_rate_override !== null
        ? Number(snap.company.rbi_bank_rate_override)
        : null
    );
  }, []);

  useEffect(() => {
    let active = true;
    (async () => {
      try {
        const supabase = getSupabaseClient();
        const { data: sessionData } = await supabase.auth.getSession();
        let initialCompanyId = DEMO_COMPANY_ID;

        if (sessionData.session) {
          const { data: existingSandbox } = await supabase
            .from("companies")
            .select("id")
            .eq("owner_id", sessionData.session.user.id)
            .eq("is_sandbox", true)
            .limit(1)
            .maybeSingle();

          if (existingSandbox?.id) {
            initialCompanyId = existingSandbox.id;
          }
        }

        if (active) {
          await refreshWorkspace(initialCompanyId);
        }
      } catch (err) {
        if (active) {
          setErrorBanner(
            err instanceof Error ? err.message : "Failed to load compliance workspace."
          );
        }
      } finally {
        if (active) setLoading(false);
      }
    })();
    return () => {
      active = false;
    };
  }, [refreshWorkspace]);

  const isSandboxActive = Boolean(company?.is_sandbox);

  const ensureEditableSandbox = useCallback(async () => {
    const wasSandbox = Boolean(company?.is_sandbox && company.id !== DEMO_COMPANY_ID);
    if (!wasSandbox) setSandboxBusy(true);
    try {
      const res = await ensureJudgeSandbox();
      if (res.companyId !== company?.id) {
        await refreshWorkspace(res.companyId);
        showToast("Editable Judge Sandbox activated (Isolated RLS).");
      }
      return { companyId: res.companyId, accessToken: res.accessToken };
    } finally {
      if (!wasSandbox) setSandboxBusy(false);
    }
  }, [company, refreshWorkspace, showToast]);

  const handleLaunchSandbox = async () => {
    setErrorBanner(null);
    try {
      await ensureEditableSandbox();
    } catch (err) {
      setErrorBanner(
        err instanceof Error ? err.message : "Failed to launch judge sandbox."
      );
    }
  };

  const handleResetSandbox = async () => {
    setSandboxBusy(true);
    setErrorBanner(null);
    try {
      const newId = await resetJudgeSandboxWorkspace();
      setSelectedInvoiceId(null);
      await refreshWorkspace(newId);
      setAsOfDate(DEFAULT_DEMO_AS_OF_DATE);
      showToast("Judge Sandbox reset to clean 5-scenario baseline.");
    } catch (err) {
      setErrorBanner(
        err instanceof Error ? err.message : "Failed to reset judge sandbox."
      );
    } finally {
      setSandboxBusy(false);
    }
  };

  const persistCompanyPatch = useCallback(
    async (patch: Partial<Company>) => {
      if (!company?.is_sandbox) return;
      const supabase = getSupabaseClient();
      await supabase.from("companies").update(patch).eq("id", company.id);
    },
    [company]
  );

  const handleBudgetChange = (val: number) => {
    setAvailableCashBudget(val);
    void persistCompanyPatch({ available_cash_budget: val });
  };

  const handleTaxRateChange = (val: number) => {
    setTaxSlabRate(val);
    void persistCompanyPatch({ tax_slab_rate: val });
  };

  const handleTaxRegimeChange = (regime: TaxRegime) => {
    setTaxRegime(regime);
    void persistCompanyPatch({ tax_regime: regime });
  };

  const handleRbiOverrideChange = (val: number | null) => {
    setRbiOverrideRate(val);
    void persistCompanyPatch({ rbi_bank_rate_override: val });
  };

  const filteredInvoices = useMemo(() => {
    const q = debouncedSearchQuery.trim().toLowerCase();
    if (!q) return invoices;
    return invoices.filter(
      (inv) =>
        inv.invoice_number.toLowerCase().includes(q) ||
        (inv.vendor?.name ?? "").toLowerCase().includes(q) ||
        (inv.vendor?.udyam_number ?? "").toLowerCase().includes(q)
    );
  }, [invoices, debouncedSearchQuery]);

  const summary = useMemo(
    () =>
      runLiquidityArbitrage({
        invoices,
        availableCashBudget,
        taxSlabRate,
        taxRegime,
        rbiRates,
        rbiOverrideRate,
        asOfDate,
      }),
    [
      invoices,
      availableCashBudget,
      taxSlabRate,
      taxRegime,
      rbiRates,
      rbiOverrideRate,
      asOfDate,
    ]
  );

  const alertCount = useMemo(() => {
    return invoices.filter((inv) => {
      if (
        inv.status !== "Pending" ||
        !inv.vendor?.is_43bh_eligible ||
        !inv.final_statutory_payment_deadline
      ) {
        return false;
      }
      const daysLeft = diffDaysIso(asOfDate, inv.final_statutory_payment_deadline);
      if (daysLeft <= 5 && !inv.alert_5d_sent) return true;
      if (daysLeft > 5 && daysLeft <= 15 && !inv.alert_15d_sent) return true;
      return false;
    }).length;
  }, [invoices, asOfDate]);

  const selectedInvoice = useMemo(
    () => invoices.find((i) => i.id === selectedInvoiceId) ?? null,
    [invoices, selectedInvoiceId]
  );

  const findInvoiceTargetId = async (
    targetCompanyId: string,
    origInvoice: Invoice
  ): Promise<string> => {
    if (targetCompanyId === origInvoice.company_id) return origInvoice.id;
    const supabase = getSupabaseClient();
    const { data } = await supabase
      .from("invoices")
      .select("id")
      .eq("company_id", targetCompanyId)
      .eq("invoice_number", origInvoice.invoice_number)
      .limit(1)
      .maybeSingle();
    if (!data?.id) {
      throw new Error("Could not locate cloned invoice in sandbox.");
    }
    return data.id;
  };

  const handleLogObjection = async (
    invoice: Invoice,
    objectionDate: string,
    reason: string
  ) => {
    setActionBusy(true);
    try {
      const ctx = await ensureEditableSandbox();
      const targetInvId = await findInvoiceTargetId(ctx.companyId, invoice);
      const supabase = getSupabaseClient();

      const { error } = await supabase.from("defect_objections").insert({
        company_id: ctx.companyId,
        invoice_id: targetInvId,
        objection_date: objectionDate,
        reason,
      });

      if (error) throw new Error(error.message);

      await refreshWorkspace(ctx.companyId);
      if (selectedInvoiceId) setSelectedInvoiceId(targetInvId);
      showToast(`Quality dispute logged for ${invoice.invoice_number}.`);
    } finally {
      setActionBusy(false);
    }
  };

  const handleResolveObjection = async (invoice: Invoice, resolvedDate: string) => {
    setActionBusy(true);
    try {
      const ctx = await ensureEditableSandbox();
      const targetInvId = await findInvoiceTargetId(ctx.companyId, invoice);
      const supabase = getSupabaseClient();

      const { data: openRows } = await supabase
        .from("defect_objections")
        .select("id")
        .eq("company_id", ctx.companyId)
        .eq("invoice_id", targetInvId)
        .is("resolved_date", null);

      if (openRows && openRows.length > 0) {
        const { error } = await supabase
          .from("defect_objections")
          .update({ resolved_date: resolvedDate })
          .eq("id", openRows[0].id);
        if (error) throw new Error(error.message);
      } else {
        const { error } = await supabase
          .from("invoices")
          .update({ objection_resolution_date: resolvedDate, status: "Pending" })
          .eq("id", targetInvId);
        if (error) throw new Error(error.message);
      }

      await refreshWorkspace(ctx.companyId);
      if (selectedInvoiceId) setSelectedInvoiceId(targetInvId);
      showToast(
        `Quality dispute resolved for ${invoice.invoice_number}; due date updated.`
      );
    } finally {
      setActionBusy(false);
    }
  };

  const handleMarkSettled = async (invoice: Invoice, paidDate: string) => {
    setActionBusy(true);
    try {
      const ctx = await ensureEditableSandbox();
      const targetInvId = await findInvoiceTargetId(ctx.companyId, invoice);
      const supabase = getSupabaseClient();

      const { error } = await supabase
        .from("invoices")
        .update({ status: "Paid", paid_date: paidDate })
        .eq("id", targetInvId);

      if (error) throw new Error(error.message);

      await refreshWorkspace(ctx.companyId);
      if (selectedInvoiceId) setSelectedInvoiceId(targetInvId);
      showToast(`Invoice ${invoice.invoice_number} marked Paid.`);
    } finally {
      setActionBusy(false);
    }
  };

  const handleDownloadAuditNote = useCallback(
    (inv: Invoice) => {
      const note = buildForm3CdClause22AuditNote({
        company,
        invoice: inv,
        allocation: summary.allocations[inv.id],
        taxRegime,
        taxSlabRate,
        fyEndDate: summary.fyEndDate,
        asOfDate,
      });
      triggerTextDownload(
        `Form_3CD_Clause22_Working_Note_${inv.invoice_number}.txt`,
        note,
        "text/plain;charset=utf-8"
      );
      showToast(`Downloaded Form 3CD Clause 22 voucher for ${inv.invoice_number}.`);
    },
    [company, summary, taxRegime, taxSlabRate, asOfDate, showToast]
  );

  const handleMarkPaidAndVoucher = async (invoice: Invoice) => {
    await handleMarkSettled(invoice, asOfDate);
    handleDownloadAuditNote({ ...invoice, status: "Paid", paid_date: asOfDate });
  };

  const handleVerifyVendor = async (invoice: Invoice) => {
    if (!invoice.vendor) return;
    setActionBusy(true);
    try {
      const ctx = await ensureEditableSandbox();
      const targetInvId = await findInvoiceTargetId(ctx.companyId, invoice);
      const supabase = getSupabaseClient();

      const { data: invRow } = await supabase
        .from("invoices")
        .select("vendor_id")
        .eq("id", targetInvId)
        .maybeSingle();

      if (!invRow?.vendor_id) throw new Error("Vendor record not found.");

      const { error } = await supabase
        .from("vendors")
        .update({
          eligibility_verified_at: new Date().toISOString(),
          eligibility_source: "Manual Udyam Portal Confirmation (Sandbox)",
        })
        .eq("id", invRow.vendor_id);

      if (error) throw new Error(error.message);

      await refreshWorkspace(ctx.companyId);
      if (selectedInvoiceId) setSelectedInvoiceId(targetInvId);
      showToast(`Vendor ${invoice.vendor.name} verified on Udyam.`);
    } finally {
      setActionBusy(false);
    }
  };

  const handleSaveParsedInvoice = async (payload: VerifiedInvoiceSubmission) => {
    setActionBusy(true);
    try {
      const ctx = await ensureEditableSandbox();
      const supabase = getSupabaseClient();

      const { data: vendorRow, error: vErr } = await supabase
        .from("vendors")
        .insert({
          company_id: ctx.companyId,
          name: payload.vendorName,
          udyam_number: payload.udyamNumber,
          udyam_registration_date: payload.udyamRegistrationDate,
          enterprise_tier: payload.enterpriseTier,
          activity_type: payload.activityType,
          eligibility_verified_at: payload.udyamVerified
            ? new Date().toISOString()
            : null,
          eligibility_source: payload.udyamVerified
            ? "User Confirmed Udyam Portal Check"
            : null,
        })
        .select("id")
        .single();

      if (vErr || !vendorRow) {
        throw new Error(vErr?.message ?? "Failed to create vendor record.");
      }

      const { data: invRow, error: iErr } = await supabase
        .from("invoices")
        .insert({
          company_id: ctx.companyId,
          vendor_id: vendorRow.id,
          invoice_number: payload.invoiceNumber,
          amount: payload.amount,
          delivery_date: payload.deliveryDate,
          has_written_agreement: payload.hasWrittenAgreement,
          agreed_credit_days: payload.agreedCreditDays,
          status: "Pending",
        })
        .select("id")
        .single();

      if (iErr || !invRow) {
        throw new Error(iErr?.message ?? "Failed to create invoice record.");
      }

      await refreshWorkspace(ctx.companyId);
      showToast(`Saved ${payload.invoiceNumber} to statutory ledger.`);
    } finally {
      setActionBusy(false);
    }
  };

  const handleExportMsme1 = () => {
    const csv = buildFormMsme1Csv({
      companyName: company?.name ?? "Sahyadri Auto Components Pvt. Ltd.",
      invoices,
      asOfDate,
    });
    triggerTextDownload("Form_MSME1_HalfYearly_Draft.csv", csv, "text/csv;charset=utf-8");
    showToast("Downloaded Form_MSME1_HalfYearly_Draft.csv.");
  };

  const handleTriggerAlerts = async (recipientOverride?: string) => {
    const ctx = await ensureEditableSandbox();
    const res = await fetch("/api/send-alerts", {
      method: "POST",
      headers: {
        "Content-Type": "application/json",
        Authorization: `Bearer ${ctx.accessToken}`,
      },
      body: JSON.stringify({
        companyId: ctx.companyId,
        asOfDate,
        recipientEmail: recipientOverride,
      }),
    });
    const json = await res.json();
    if (!res.ok) {
      throw new Error(json.error ?? "Failed to send deadline alerts.");
    }
    await refreshWorkspace(ctx.companyId);
    return json;
  };

  const handleTriggerBellAlerts = async () => {
    setAlertSending(true);
    setErrorBanner(null);
    try {
      const res = await handleTriggerAlerts();
      showToast(
        res.sentCount > 0
          ? `Sent ${res.sentCount} deadline alert(s) to ${res.recipient} (${res.skippedCount} skipped, ${res.failedCount} failed).`
          : `All pending deadline alerts already sent (${res.skippedCount} checked).`
      );
    } catch (err) {
      const msg =
        err instanceof Error ? err.message : "Failed to dispatch deadline alerts.";
      setErrorBanner(
        msg === "Failed to fetch"
          ? "Unable to reach /api/send-alerts. Ensure the Next.js server is running on this port and refresh the page."
          : msg
      );
    } finally {
      setAlertSending(false);
    }
  };

  useEffect(() => {
    const onEscape = (e: KeyboardEvent) => {
      if (e.key !== "Escape") return;
      if (alertsOpen) setAlertsOpen(false);
      else if (disputeModalOpen) {
        setDisputeModalOpen(false);
        setDisputeTargetInvoice(null);
      } else if (simulatorDrawerOpen) setSimulatorDrawerOpen(false);
      else if (addDrawerOpen) setAddDrawerOpen(false);
      else if (selectedInvoiceId) setSelectedInvoiceId(null);
      else if (mobileNavOpen) setMobileNavOpen(false);
    };
    window.addEventListener("keydown", onEscape);
    return () => window.removeEventListener("keydown", onEscape);
  }, [
    alertsOpen,
    disputeModalOpen,
    simulatorDrawerOpen,
    addDrawerOpen,
    selectedInvoiceId,
    mobileNavOpen,
  ]);

  if (loading) {
    return (
      <div
        aria-busy="true"
        aria-label="Loading TaxShield dashboard"
        className="min-h-screen overflow-x-clip bg-[#F5F7FB] lg:pl-56 xl:pl-60"
      >
        <div className="h-16 border-b border-[#E8EEF5] bg-white px-6 py-4">
          <div className="h-8 w-72 max-w-full animate-pulse rounded-xl bg-slate-200" />
        </div>
        <div className="mx-auto max-w-[1600px] space-y-5 px-4 py-6 sm:px-6 lg:px-8">
          <div className="h-9 w-56 animate-pulse rounded-xl bg-slate-200" />
          <div className="grid grid-cols-1 gap-5 sm:grid-cols-2 xl:grid-cols-4">
            {[0, 1, 2, 3].map((k) => (
              <div key={k} className="saas-card h-32 animate-pulse bg-white/80 p-5" />
            ))}
          </div>
          <div className="grid grid-cols-1 gap-5 md:grid-cols-2 xl:grid-cols-12">
            <div className="saas-card h-64 animate-pulse bg-white/80 md:col-span-2 xl:col-span-5" />
            <div className="saas-card h-64 animate-pulse bg-white/80 xl:col-span-4" />
            <div className="saas-card h-64 animate-pulse bg-white/80 xl:col-span-3" />
          </div>
        </div>
      </div>
    );
  }

  return (
    <div className="min-h-screen overflow-x-clip bg-[#F5F7FB] lg:pl-56 xl:pl-60">
      <a
        href="#main-content"
        className="sr-only focus:not-sr-only focus:fixed focus:left-4 focus:top-4 focus:z-50 focus:rounded-xl focus:bg-[#1864F2] focus:px-4 focus:py-2 focus:text-xs focus:font-semibold focus:text-white"
      >
        Skip to main content
      </a>
      <SidebarNav
        activeTab={activeTab}
        onSelectTab={setActiveTab}
        isSandboxActive={isSandboxActive}
        sandboxBusy={sandboxBusy}
        onLaunchSandbox={() => void handleLaunchSandbox()}
        onResetSandbox={() => void handleResetSandbox()}
        onOpenLegalGuide={() => setActiveTab("reports")}
        mobileOpen={mobileNavOpen}
        onCloseMobile={() => setMobileNavOpen(false)}
      />

      <TopBar
        searchQuery={searchQuery}
        onSearchChange={(q) => {
          setSearchQuery(q);
          if (q.trim() && activeTab === "dashboard") {
            setActiveTab("invoices");
          }
        }}
        taxRegime={taxRegime}
        onTaxRegimeChange={handleTaxRegimeChange}
        alertCount={alertCount}
        alertSending={alertSending}
        onTriggerBellAlerts={() => void handleTriggerBellAlerts()}
        isSandboxActive={isSandboxActive}
        companyName={company?.name ?? "Sahyadri Mfg Pvt Ltd"}
        onOpenMobileNav={() => setMobileNavOpen(true)}
      />

      <main
        id="main-content"
        className="mx-auto w-full max-w-[1600px] space-y-5 px-4 pt-6 pb-20 sm:px-6 lg:px-8"
      >
        {errorBanner && (
          <div className="flex flex-wrap items-center justify-between gap-2 rounded-2xl border border-red-200 bg-red-50 px-4 py-3 text-xs text-red-700">
            <div className="flex min-w-0 items-center gap-2">
              <AlertTriangle className="h-4 w-4 shrink-0" />
              <span className="break-words">{errorBanner}</span>
            </div>
            <button
              type="button"
              onClick={() => setErrorBanner(null)}
              className="shrink-0 cursor-pointer font-semibold underline"
            >
              Dismiss
            </button>
          </div>
        )}

        {toastMsg && (
          <div className="flex items-center gap-2 rounded-2xl border border-emerald-200 bg-emerald-50 px-4 py-2.5 text-xs font-medium text-emerald-900">
            <CheckCircle2 className="h-4 w-4 shrink-0 text-emerald-600" />
            <span>{toastMsg}</span>
          </div>
        )}

        {activeTab === "dashboard" && (
          <DashboardView
            invoices={filteredInvoices}
            summary={summary}
            taxRegime={taxRegime}
            taxSlabRate={taxSlabRate}
            asOfDate={asOfDate}
            actionBusy={actionBusy || sandboxBusy}
            onNavigateTab={setActiveTab}
            onOpenAddInvoice={() => setAddDrawerOpen(true)}
            onOpenSimulator={() => setSimulatorDrawerOpen(true)}
            onOpenDisputeModal={(inv) => {
              setDisputeTargetInvoice(inv ?? null);
              setDisputeModalOpen(true);
            }}
            onExportMsme1={handleExportMsme1}
            onMarkPaidAndVoucher={(inv) =>
              void runGuardedAction(() => handleMarkPaidAndVoucher(inv))
            }
            onQuickResolveDispute={(inv) =>
              void runGuardedAction(() => handleResolveObjection(inv, asOfDate))
            }
            onDownloadAuditNote={handleDownloadAuditNote}
            onViewBreakdown={(inv) => setSelectedInvoiceId(inv.id)}
          />
        )}

        {activeTab === "invoices" && (
          <div className="space-y-5">
            <div className="flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
              <div>
                <h1 className="text-2xl font-bold tracking-tight text-[#111827]">
                  Invoices
                </h1>
                <p className="mt-0.5 text-sm text-[#6B7280]">
                  Full searchable ledger with Sec. 15 statutory caps and Sec. 2(b) dispute
                  tracking
                </p>
              </div>
              <button
                type="button"
                onClick={() => setAddDrawerOpen(true)}
                className="inline-flex w-full cursor-pointer items-center justify-center gap-2 rounded-xl bg-[#1864F2] px-4 py-2.5 text-sm font-semibold text-white shadow-sm hover:bg-[#1557D0] sm:w-auto"
              >
                <Plus className="h-4 w-4" />
                Add Invoice
              </button>
            </div>

            <InvoiceLedgerTable
              invoices={filteredInvoices}
              allocations={summary.allocations}
              fyEndDate={summary.fyEndDate}
              asOfDate={asOfDate}
              taxSlabRate={taxSlabRate}
              actionBusy={actionBusy || sandboxBusy}
              selectedInvoiceId={selectedInvoiceId}
              onSelectInvoice={(inv) => setSelectedInvoiceId(inv.id)}
              onMarkPaidAndVoucher={(inv) =>
                void runGuardedAction(() => handleMarkPaidAndVoucher(inv))
              }
              onQuickResolveDispute={(inv) =>
                void runGuardedAction(() => handleResolveObjection(inv, asOfDate))
              }
              onDownloadAuditNote={handleDownloadAuditNote}
            />
          </div>
        )}

        {activeTab === "vendors" && (
          <VendorsView
            invoices={filteredInvoices}
            isBusy={actionBusy || sandboxBusy}
            onVerifyVendor={(inv) => runGuardedAction(() => handleVerifyVendor(inv))}
            onSelectInvoice={(inv) => setSelectedInvoiceId(inv.id)}
          />
        )}

        {activeTab === "optimizer" && (
          <div className="space-y-5">
            <div>
              <h1 className="text-2xl font-bold tracking-tight text-[#111827]">
                Tax Optimizer
              </h1>
              <p className="mt-0.5 text-sm text-[#6B7280]">
                Interactive March 31 Cash-vs-Tax Arbitrage Simulator (0/1 Knapsack)
              </p>
            </div>

            <LiquidityOptimizer
              availableCashBudget={availableCashBudget}
              taxSlabRate={taxSlabRate}
              taxRegime={taxRegime}
              rbiOverrideRate={rbiOverrideRate}
              asOfDate={asOfDate}
              summary={summary}
              onChangeBudget={handleBudgetChange}
              onChangeTaxRate={handleTaxRateChange}
              onChangeTaxRegime={handleTaxRegimeChange}
              onChangeRbiOverride={handleRbiOverrideChange}
              onChangeAsOfDate={setAsOfDate}
            />

            <InvoiceLedgerTable
              invoices={filteredInvoices}
              allocations={summary.allocations}
              fyEndDate={summary.fyEndDate}
              asOfDate={asOfDate}
              taxSlabRate={taxSlabRate}
              actionBusy={actionBusy || sandboxBusy}
              selectedInvoiceId={selectedInvoiceId}
              onSelectInvoice={(inv) => setSelectedInvoiceId(inv.id)}
              onMarkPaidAndVoucher={(inv) =>
                void runGuardedAction(() => handleMarkPaidAndVoucher(inv))
              }
              onQuickResolveDispute={(inv) =>
                void runGuardedAction(() => handleResolveObjection(inv, asOfDate))
              }
              onDownloadAuditNote={handleDownloadAuditNote}
            />
          </div>
        )}

        {activeTab === "reports" && (
          <ComplianceReportsView
            invoices={invoices}
            taxRegime={taxRegime}
            asOfDate={asOfDate}
            onExportMsme1={handleExportMsme1}
            onDownloadAuditNote={handleDownloadAuditNote}
          />
        )}
      </main>

      {addDrawerOpen && (
        <AddInvoiceDrawer
          isOpen={addDrawerOpen}
          isSaving={actionBusy || sandboxBusy}
          onClose={() => setAddDrawerOpen(false)}
          onSaveInvoice={handleSaveParsedInvoice}
        />
      )}

      {simulatorDrawerOpen && (
        <TaxSimulatorDrawer
          isOpen={simulatorDrawerOpen}
          onClose={() => setSimulatorDrawerOpen(false)}
          invoices={invoices}
          availableCashBudget={availableCashBudget}
          taxSlabRate={taxSlabRate}
          taxRegime={taxRegime}
          rbiOverrideRate={rbiOverrideRate}
          asOfDate={asOfDate}
          summary={summary}
          onChangeBudget={handleBudgetChange}
          onChangeTaxRate={handleTaxRateChange}
          onChangeTaxRegime={handleTaxRegimeChange}
          onChangeRbiOverride={handleRbiOverrideChange}
          onChangeAsOfDate={setAsOfDate}
        />
      )}

      {disputeModalOpen && (
        <QualityDisputeModal
          isOpen={disputeModalOpen}
          invoices={invoices}
          initialInvoice={disputeTargetInvoice}
          asOfDate={asOfDate}
          isBusy={actionBusy || sandboxBusy}
          onClose={() => {
            setDisputeModalOpen(false);
            setDisputeTargetInvoice(null);
          }}
          onLogObjection={handleLogObjection}
          onResolveObjection={handleResolveObjection}
        />
      )}

      {selectedInvoice && (
        <InvoiceAuditDrawer
          invoice={selectedInvoice}
          allocation={summary.allocations[selectedInvoice.id]}
          taxRegime={taxRegime}
          fyEndDate={summary.fyEndDate}
          asOfDate={asOfDate}
          isBusy={actionBusy || sandboxBusy}
          onClose={() => setSelectedInvoiceId(null)}
          onLogObjection={handleLogObjection}
          onResolveObjection={handleResolveObjection}
          onMarkSettled={handleMarkSettled}
          onVerifyVendor={handleVerifyVendor}
          onDownloadAuditNote={handleDownloadAuditNote}
        />
      )}

      {alertsOpen && (
        <AlertPreviewModal
          isOpen={alertsOpen}
          invoices={invoices}
          asOfDate={asOfDate}
          taxSlabRate={taxSlabRate}
          isSandboxActive={isSandboxActive}
          onClose={() => setAlertsOpen(false)}
          onTriggerAlerts={handleTriggerAlerts}
        />
      )}

      <FloatingSandboxPill
        isSandboxActive={isSandboxActive}
        isBusy={sandboxBusy}
        onResetDemo={() => void handleResetSandbox()}
      />
    </div>
  );
}
