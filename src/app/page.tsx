"use client";

import { useCallback, useEffect, useMemo, useState } from "react";
import { AlertTriangle, CheckCircle2, Loader2 } from "lucide-react";
import { AlertPreviewModal } from "@/components/AlertPreviewModal";
import { InvoiceAuditDrawer } from "@/components/InvoiceAuditDrawer";
import { InvoiceLedgerTable } from "@/components/InvoiceLedgerTable";
import { LiquidityOptimizer } from "@/components/LiquidityOptimizer";
import {
  ParseInvoiceModal,
  type VerifiedInvoiceSubmission,
} from "@/components/ParseInvoiceModal";
import { TopNavBar } from "@/components/TopNavBar";
import {
  DEFAULT_DEMO_AS_OF_DATE,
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
import type { Company, Invoice, RbiBankRate, TaxRegime } from "@/lib/types";

export default function DashboardPage() {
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

  // Modals & Drawers
  const [selectedInvoiceId, setSelectedInvoiceId] = useState<string | null>(null);
  const [parserOpen, setParserOpen] = useState(false);
  const [alertsOpen, setAlertsOpen] = useState(false);
  const [sandboxBusy, setSandboxBusy] = useState(false);
  const [actionBusy, setActionBusy] = useState(false);

  const showToast = useCallback((msg: string) => {
    setToastMsg(msg);
    setTimeout(() => {
      setToastMsg((prev) => (prev === msg ? null : prev));
    }, 4500);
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
            err instanceof Error
              ? err.message
              : "Failed to load compliance workspace."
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
    if (company?.is_sandbox && company.id !== DEMO_COMPANY_ID) {
      const supabase = getSupabaseClient();
      const { data: sessionData } = await supabase.auth.getSession();
      return {
        companyId: company.id,
        accessToken: sessionData.session?.access_token ?? "",
      };
    }

    setSandboxBusy(true);
    try {
      const res = await ensureJudgeSandbox();
      await refreshWorkspace(res.companyId);
      showToast("Isolated Judge Sandbox launched with Row Level Security.");
      return { companyId: res.companyId, accessToken: res.accessToken };
    } finally {
      setSandboxBusy(false);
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
      .single();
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

      if (error) {
        throw new Error(error.message);
      }

      await refreshWorkspace(ctx.companyId);
      setSelectedInvoiceId(targetInvId);
      showToast(`Defect objection logged for ${invoice.invoice_number}.`);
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
      setSelectedInvoiceId(targetInvId);
      showToast(
        `Defect resolved for ${invoice.invoice_number}; statutory deadline recalculated.`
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
      setSelectedInvoiceId(targetInvId);
      showToast(`Invoice ${invoice.invoice_number} marked settled.`);
    } finally {
      setActionBusy(false);
    }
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
        .single();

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
      setSelectedInvoiceId(targetInvId);
      showToast(`Vendor ${invoice.vendor.name} verified as Eligible.`);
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

      if (payload.hasDefectObjection && payload.defectObjectionDate) {
        const { error: oErr } = await supabase.from("defect_objections").insert({
          company_id: ctx.companyId,
          invoice_id: invRow.id,
          objection_date: payload.defectObjectionDate,
          reason:
            payload.defectReason ?? "Written quality defect objection logged.",
        });
        if (oErr) {
          throw new Error(oErr.message);
        }
      }

      await refreshWorkspace(ctx.companyId);
      setSelectedInvoiceId(invRow.id);
      showToast(`Saved ${payload.invoiceNumber} to statutory ledger.`);
    } finally {
      setActionBusy(false);
    }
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
      throw new Error(json.error ?? "Failed to send Brevo alerts.");
    }
    await refreshWorkspace(ctx.companyId);
    return json;
  };

  if (loading) {
    return (
      <div className="flex min-h-screen items-center justify-center bg-[#F6F9FC]">
        <div className="flex items-center gap-2.5 text-sm font-medium text-[#425466]">
          <Loader2 className="h-4 w-4 animate-spin text-[#635BFF]" />
          Loading MSME Statutory Ledger...
        </div>
      </div>
    );
  }

  return (
    <div className="min-h-screen bg-[#F6F9FC]">
      <TopNavBar
        companyName={company?.name ?? "Sahyadri Auto Components Pvt. Ltd."}
        taxRegime={taxRegime}
        isSandboxActive={isSandboxActive}
        sandboxBusy={sandboxBusy}
        onLaunchSandbox={() => void handleLaunchSandbox()}
        onResetSandbox={() => void handleResetSandbox()}
        onOpenAlerts={() => setAlertsOpen(true)}
        onExportMsme1={() => {
          const csv = buildFormMsme1Csv({
            companyName: company?.name ?? "Sahyadri Auto Components Pvt. Ltd.",
            invoices,
            asOfDate,
          });
          triggerTextDownload(
            "Form_MSME1_HalfYearly_Draft.csv",
            csv,
            "text/csv;charset=utf-8"
          );
          showToast(
            "Downloaded Form_MSME1_HalfYearly_Draft.csv (draft preparation export)."
          );
        }}
        onOpenParser={() => setParserOpen(true)}
      />

      <main className="mx-auto max-w-7xl space-y-6 px-4 py-6 sm:px-6 lg:px-8">
        {errorBanner && (
          <div className="flex items-center justify-between rounded-lg border border-red-200 bg-red-50 px-4 py-3 text-xs text-[#DF1B41]">
            <div className="flex items-center gap-2">
              <AlertTriangle className="h-4 w-4 shrink-0" />
              <span>{errorBanner}</span>
            </div>
            <button
              type="button"
              onClick={() => setErrorBanner(null)}
              className="cursor-pointer font-semibold underline"
            >
              Dismiss
            </button>
          </div>
        )}

        {toastMsg && (
          <div className="flex items-center gap-2 rounded-lg border border-emerald-200 bg-emerald-50 px-4 py-2.5 text-xs font-medium text-emerald-900">
            <CheckCircle2 className="h-4 w-4 shrink-0 text-emerald-600" />
            <span>{toastMsg}</span>
          </div>
        )}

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
          invoices={invoices}
          allocations={summary.allocations}
          fyEndDate={summary.fyEndDate}
          asOfDate={asOfDate}
          selectedInvoiceId={selectedInvoiceId}
          onSelectInvoice={(inv) => setSelectedInvoiceId(inv.id)}
        />
      </main>

      <InvoiceAuditDrawer
        invoice={selectedInvoice}
        allocation={
          selectedInvoice ? summary.allocations[selectedInvoice.id] : undefined
        }
        taxRegime={taxRegime}
        fyEndDate={summary.fyEndDate}
        isBusy={actionBusy || sandboxBusy}
        onClose={() => setSelectedInvoiceId(null)}
        onLogObjection={handleLogObjection}
        onResolveObjection={handleResolveObjection}
        onMarkSettled={handleMarkSettled}
        onVerifyVendor={handleVerifyVendor}
        onDownloadAuditNote={(inv) => {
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
          showToast(
            `Downloaded internal audit working note for ${inv.invoice_number}.`
          );
        }}
      />

      <ParseInvoiceModal
        isOpen={parserOpen}
        isSaving={actionBusy || sandboxBusy}
        onClose={() => setParserOpen(false)}
        onSaveInvoice={handleSaveParsedInvoice}
      />

      <AlertPreviewModal
        isOpen={alertsOpen}
        invoices={invoices}
        asOfDate={asOfDate}
        taxSlabRate={taxSlabRate}
        isSandboxActive={isSandboxActive}
        onClose={() => setAlertsOpen(false)}
        onTriggerAlerts={handleTriggerAlerts}
      />
    </div>
  );
}
