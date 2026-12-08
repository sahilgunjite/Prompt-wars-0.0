import { createClient } from "@supabase/supabase-js";
import { NextResponse } from "next/server";
import { checkRateLimit, getClientIp, isSameOriginRequest } from "@/lib/rateLimit";
import { normalizeDateToIso } from "@/lib/ruleParser";
import type { RbiBankRate, TaxRegime } from "@/lib/types";

const EMAIL_REGEX = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;
const DATE_REGEX = /^\d{4}-\d{2}-\d{2}$/;
const BREVO_ENDPOINT = "https://api.brevo.com/v3/smtp/email";

interface AlertInvoiceRow {
  id: string;
  company_id: string;
  invoice_number: string;
  amount: number;
  final_statutory_payment_deadline: string;
  rule_applied_note: string | null;
  status: string;
  alert_15d_sent: boolean;
  alert_15d_claimed_at: string | null;
  alert_5d_sent: boolean;
  alert_5d_claimed_at: string | null;
  vendors: {
    name: string;
    udyam_number: string | null;
    is_43bh_eligible: boolean;
  } | null;
}

interface CompanyRow {
  id: string;
  owner_id: string | null;
  is_sandbox: boolean;
  name: string;
  tax_regime: TaxRegime;
  tax_slab_rate: number;
  rbi_bank_rate_override: number | null;
}

function daysBetweenIso(fromIso: string, toIso: string): number {
  const fromMs = Date.parse(`${fromIso}T00:00:00Z`);
  const toMs = Date.parse(`${toIso}T00:00:00Z`);
  return Math.round((toMs - fromMs) / 86400000);
}

function formatInr(amount: number): string {
  return new Intl.NumberFormat("en-IN", {
    style: "currency",
    currency: "INR",
    maximumFractionDigits: 0,
  }).format(amount);
}

function escapeHtml(text: string): string {
  return text
    .replace(/&/g, "&amp;")
    .replace(/</g, "&lt;")
    .replace(/>/g, "&gt;")
    .replace(/"/g, "&quot;");
}

function getActiveRbiRate(
  rates: RbiBankRate[],
  asOfDate: string,
  overrideRate: number | null
): number {
  if (overrideRate !== null && overrideRate > 0) {
    return overrideRate;
  }
  const match = rates.find(
    (r) =>
      r.effective_from <= asOfDate &&
      (r.effective_to === null || r.effective_to >= asOfDate)
  );
  return match?.rate_percent ?? rates[0]?.rate_percent ?? 6.25;
}

function buildAlertEmailHtml(params: {
  company: CompanyRow;
  invoice: AlertInvoiceRow;
  tier: "5-day" | "15-day";
  daysLeft: number;
  estimatedTaxImpact: number;
  threeXRbiRate: number;
}): string {
  const regimeLabel =
    params.company.tax_regime === "ITA_1961_43BH"
      ? "Income-tax Act, 1961 — Sec. 43B(h)"
      : "Income-tax Act, 2025 — Sec. 37(2)(g) & Sec. 37(3)";

  const urgencyColor = params.tier === "5-day" ? "#DF1B41" : "#D97706";
  const urgencyLabel =
    params.daysLeft < 0
      ? `OVERDUE by ${Math.abs(params.daysLeft)} day(s)`
      : `Due in ${params.daysLeft} day(s)`;

  return `
  <div style="font-family:Inter,-apple-system,BlinkMacSystemFont,Segoe UI,sans-serif;background:#F6F9FC;padding:24px;color:#0A2540;">
    <div style="max-width:600px;margin:0 auto;background:#FFFFFF;border:1px solid #E3E8EE;border-radius:8px;padding:24px;">
      <div style="font-size:11px;font-weight:700;letter-spacing:0.08em;text-transform:uppercase;color:#635BFF;">
        MSME Tax-Shield Copilot • ${escapeHtml(params.tier.toUpperCase())} Statutory Alert
      </div>
      <h2 style="margin:8px 0 4px;font-size:18px;color:#0A2540;">
        ${escapeHtml(params.invoice.vendors?.name ?? "MSE Supplier")} (${escapeHtml(params.invoice.invoice_number)})
      </h2>
      <p style="margin:0 0 16px;font-size:13px;color:#425466;">
        Company: <strong>${escapeHtml(params.company.name)}</strong> •
        <span style="color:${urgencyColor};font-weight:600;">${escapeHtml(urgencyLabel)}</span>
      </p>
      <table style="width:100%;border-collapse:collapse;font-size:13px;border-top:1px solid #E3E8EE;">
        <tr>
          <td style="padding:10px 0;color:#425466;border-bottom:1px solid #E3E8EE;">Invoice Principal</td>
          <td style="padding:10px 0;text-align:right;font-weight:600;border-bottom:1px solid #E3E8EE;">${escapeHtml(formatInr(params.invoice.amount))}</td>
        </tr>
        <tr>
          <td style="padding:10px 0;color:#425466;border-bottom:1px solid #E3E8EE;">Final Statutory Payment Deadline</td>
          <td style="padding:10px 0;text-align:right;font-weight:600;border-bottom:1px solid #E3E8EE;">${escapeHtml(params.invoice.final_statutory_payment_deadline)}</td>
        </tr>
        <tr>
          <td style="padding:10px 0;color:#425466;border-bottom:1px solid #E3E8EE;">Sec. 15 Rule Applied</td>
          <td style="padding:10px 0;text-align:right;border-bottom:1px solid #E3E8EE;">${escapeHtml(params.invoice.rule_applied_note ?? "Sec. 15 Statutory Cap")}</td>
        </tr>
        <tr>
          <td style="padding:10px 0;color:#425466;border-bottom:1px solid #E3E8EE;">Active Tax Provision</td>
          <td style="padding:10px 0;text-align:right;border-bottom:1px solid #E3E8EE;">${escapeHtml(regimeLabel)}</td>
        </tr>
        <tr>
          <td style="padding:10px 0;color:#425466;border-bottom:1px solid #E3E8EE;">Estimated Tax Impact (Timing Deferral)</td>
          <td style="padding:10px 0;text-align:right;font-weight:600;color:#DF1B41;border-bottom:1px solid #E3E8EE;">${escapeHtml(formatInr(params.estimatedTaxImpact))}</td>
        </tr>
        <tr>
          <td style="padding:10px 0;color:#425466;">Sec. 16 Delayed-Payment Rate (3× RBI Bank Rate)</td>
          <td style="padding:10px 0;text-align:right;font-weight:600;">${params.threeXRbiRate.toFixed(2)}% p.a. (monthly rests)</td>
        </tr>
      </table>
      <p style="margin:16px 0 0;font-size:11px;color:#697386;line-height:1.5;">
        Automated compliance estimate. Sec. 16 compound interest is disallowed for income-tax deduction under Sec. 23 of the MSMED Act, 2006. Verify Udyam portal certificate before settlement.
      </p>
    </div>
  </div>`;
}

async function handleSendAlerts(req: Request) {
  if (!isSameOriginRequest(req)) {
    return NextResponse.json({ error: "Forbidden origin." }, { status: 403 });
  }

  const supabaseUrl = process.env.NEXT_PUBLIC_SUPABASE_URL?.trim();
  const serviceRoleKey = process.env.SUPABASE_SERVICE_ROLE_KEY?.trim();
  const brevoApiKey = process.env.BREVO_API_KEY?.trim();
  const brevoSender = process.env.BREVO_SENDER_EMAIL?.trim();
  const defaultRecipient = process.env.ALERT_RECIPIENT_EMAIL?.trim();
  const cronSecret = process.env.CRON_SECRET?.trim();

  if (!supabaseUrl || !serviceRoleKey) {
    return NextResponse.json(
      { error: "Server Supabase credentials are not configured." },
      { status: 500 }
    );
  }

  const authHeader = req.headers.get("authorization") ?? "";
  const bearerToken = authHeader.startsWith("Bearer ") ? authHeader.slice(7).trim() : "";

  if (!bearerToken) {
    return NextResponse.json(
      { error: "Missing Authorization Bearer token." },
      { status: 401 }
    );
  }

  let body: {
    companyId?: unknown;
    recipientEmail?: unknown;
    asOfDate?: unknown;
  } = {};

  if (req.method === "POST") {
    try {
      body = await req.json();
    } catch {
      body = {};
    }
  }

  const supabaseAdmin = createClient(supabaseUrl, serviceRoleKey, {
    auth: { persistSession: false, autoRefreshToken: false },
  });

  const isCronAuthorized = Boolean(cronSecret && bearerToken === cronSecret);

  if (!isCronAuthorized) {
    const rl = checkRateLimit({
      key: `alerts:${getClientIp(req)}`,
      maxRequests: 10,
      windowMs: 60_000,
    });
    if (!rl.allowed) {
      return NextResponse.json(
        { error: "Rate limit exceeded for alert checks. Please wait before retrying." },
        {
          status: 429,
          headers: { "Retry-After": String(rl.retryAfterSeconds) },
        }
      );
    }
  }

  let authenticatedUserId: string | null = null;

  if (!isCronAuthorized) {
    const { data: userData, error: userError } =
      await supabaseAdmin.auth.getUser(bearerToken);
    if (userError || !userData.user) {
      return NextResponse.json(
        { error: "Unauthorized: Invalid session or cron token." },
        { status: 401 }
      );
    }
    authenticatedUserId = userData.user.id;
  }

  const requestedCompanyId =
    typeof body.companyId === "string" && body.companyId.trim()
      ? body.companyId.trim()
      : null;

  if (!isCronAuthorized && !requestedCompanyId) {
    return NextResponse.json(
      { error: "companyId is required for authenticated alert checks." },
      { status: 400 }
    );
  }

  let targetCompanies: CompanyRow[] = [];
  if (requestedCompanyId) {
    const { data: company, error: companyErr } = await supabaseAdmin
      .from("companies")
      .select(
        "id, owner_id, is_sandbox, name, tax_regime, tax_slab_rate, rbi_bank_rate_override"
      )
      .eq("id", requestedCompanyId)
      .single();

    if (companyErr || !company) {
      return NextResponse.json({ error: "Company not found." }, { status: 404 });
    }

    if (!isCronAuthorized) {
      if (!company.owner_id || company.owner_id !== authenticatedUserId) {
        return NextResponse.json(
          { error: "Forbidden: You do not own this company workspace." },
          { status: 403 }
        );
      }
    }
    targetCompanies = [company as CompanyRow];
  } else {
    const { data: companies, error: compListErr } = await supabaseAdmin
      .from("companies")
      .select(
        "id, owner_id, is_sandbox, name, tax_regime, tax_slab_rate, rbi_bank_rate_override"
      )
      .not("owner_id", "is", null)
      .order("created_at", { ascending: false })
      .limit(100);

    if (compListErr) {
      return NextResponse.json(
        { error: "Failed to query companies for scheduled alerts." },
        { status: 500 }
      );
    }
    targetCompanies = (companies ?? []) as CompanyRow[];
  }

  const rawAsOf =
    typeof body.asOfDate === "string" && DATE_REGEX.test(body.asOfDate.trim())
      ? normalizeDateToIso(body.asOfDate.trim())
      : null;

  if (typeof body.asOfDate === "string" && body.asOfDate.trim() && !rawAsOf) {
    return NextResponse.json(
      { error: "Invalid asOfDate calendar date. Expected YYYY-MM-DD." },
      { status: 400 }
    );
  }

  const asOfDate = rawAsOf ?? new Date().toISOString().slice(0, 10);

  const overrideRecipient =
    typeof body.recipientEmail === "string" && body.recipientEmail.trim()
      ? body.recipientEmail.trim()
      : null;

  if (overrideRecipient && !EMAIL_REGEX.test(overrideRecipient)) {
    return NextResponse.json(
      { error: "Invalid recipientEmail format." },
      { status: 400 }
    );
  }

  if (
    overrideRecipient &&
    (isCronAuthorized || !targetCompanies.every((c) => c.is_sandbox))
  ) {
    return NextResponse.json(
      {
        error:
          "Custom recipientEmail override is only permitted inside an authenticated Judge Sandbox.",
      },
      { status: 403 }
    );
  }

  const finalRecipient = overrideRecipient ?? defaultRecipient ?? "";
  if (!EMAIL_REGEX.test(finalRecipient)) {
    return NextResponse.json(
      { error: "ALERT_RECIPIENT_EMAIL is missing or invalid." },
      { status: 400 }
    );
  }

  if (!brevoApiKey || !brevoSender || !EMAIL_REGEX.test(brevoSender)) {
    return NextResponse.json(
      { error: "Brevo sender or API key is not configured on the server." },
      { status: 500 }
    );
  }

  const { data: rbiRates } = await supabaseAdmin
    .from("rbi_bank_rates")
    .select("*")
    .order("effective_from", { ascending: false });

  const claimNowIso = new Date().toISOString();
  const staleClaimCutoffIso = new Date(Date.now() - 2 * 60 * 1000).toISOString();

  const sent: Array<{
    invoiceNumber: string;
    tier: "5-day" | "15-day";
    messageId?: string;
  }> = [];
  const skipped: Array<{ invoiceNumber: string; reason: string }> = [];
  const failed: Array<{
    invoiceNumber: string;
    tier: "5-day" | "15-day";
    error: string;
  }> = [];

  for (const company of targetCompanies) {
    const activeRbiRate = getActiveRbiRate(
      (rbiRates ?? []) as RbiBankRate[],
      asOfDate,
      company.rbi_bank_rate_override
    );
    const threeXRbiRate = Number((activeRbiRate * 3).toFixed(2));

    const { data: invoices, error: invErr } = await supabaseAdmin
      .from("invoices")
      .select(
        "id, company_id, invoice_number, amount, final_statutory_payment_deadline, rule_applied_note, status, alert_15d_sent, alert_15d_claimed_at, alert_5d_sent, alert_5d_claimed_at, vendors(name, udyam_number, is_43bh_eligible)"
      )
      .eq("company_id", company.id)
      .eq("status", "Pending")
      .not("final_statutory_payment_deadline", "is", null);

    if (invErr || !invoices) {
      continue;
    }

    for (const rawInv of invoices) {
      const inv = rawInv as unknown as AlertInvoiceRow;
      if (!inv.vendors?.is_43bh_eligible) {
        continue;
      }

      const daysLeft = daysBetweenIso(asOfDate, inv.final_statutory_payment_deadline);

      let tier: "5-day" | "15-day" | null = null;
      if (daysLeft <= 5 && !inv.alert_5d_sent) {
        tier = "5-day";
      } else if (daysLeft > 5 && daysLeft <= 15 && !inv.alert_15d_sent) {
        tier = "15-day";
      }

      if (!tier) {
        skipped.push({
          invoiceNumber: inv.invoice_number,
          reason:
            daysLeft > 15
              ? `Outside 15-day alert window (${daysLeft}d remaining)`
              : "Alert already sent for active tier",
        });
        continue;
      }

      const sentCol = tier === "5-day" ? "alert_5d_sent" : "alert_15d_sent";
      const claimCol = tier === "5-day" ? "alert_5d_claimed_at" : "alert_15d_claimed_at";

      // Atomic claim lock preventing duplicate sends across concurrent requests
      const { data: claimedRows, error: claimErr } = await supabaseAdmin
        .from("invoices")
        .update({ [claimCol]: claimNowIso })
        .eq("id", inv.id)
        .eq(sentCol, false)
        .or(`${claimCol}.is.null,${claimCol}.lt.${staleClaimCutoffIso}`)
        .select("id");

      if (claimErr || !claimedRows || claimedRows.length === 0) {
        skipped.push({
          invoiceNumber: inv.invoice_number,
          reason: "Already claimed or sent by concurrent worker",
        });
        continue;
      }

      const estimatedTaxImpact =
        Math.round(inv.amount * (company.tax_slab_rate / 100) * 100) / 100;

      const htmlContent = buildAlertEmailHtml({
        company,
        invoice: inv,
        tier,
        daysLeft,
        estimatedTaxImpact,
        threeXRbiRate,
      });

      const brevoController = new AbortController();
      const brevoTimer = setTimeout(() => brevoController.abort(), 8000);

      try {
        const brevoRes = await fetch(BREVO_ENDPOINT, {
          method: "POST",
          headers: {
            "api-key": brevoApiKey,
            "Content-Type": "application/json",
            Accept: "application/json",
          },
          signal: brevoController.signal,
          body: JSON.stringify({
            sender: {
              name: "MSME Tax-Shield Copilot",
              email: brevoSender,
            },
            to: [{ email: finalRecipient }],
            subject: `[${tier.toUpperCase()} MSME Alert] ${inv.vendors.name} (${inv.invoice_number}) — Due ${inv.final_statutory_payment_deadline}`,
            htmlContent,
          }),
        });

        if (brevoRes.status === 201) {
          const brevoData = (await brevoRes.json().catch(() => ({}))) as {
            messageId?: string;
          };
          const { error: markSentErr } = await supabaseAdmin
            .from("invoices")
            .update({ [sentCol]: true })
            .eq("id", inv.id);

          if (markSentErr) {
            failed.push({
              invoiceNumber: inv.invoice_number,
              tier,
              error: `Email dispatched, but failed to persist idempotency flag: ${markSentErr.message}`,
            });
          } else {
            sent.push({
              invoiceNumber: inv.invoice_number,
              tier,
              messageId: brevoData.messageId,
            });
          }
        } else {
          const errText = await brevoRes.text().catch(() => "Unknown error");
          await supabaseAdmin
            .from("invoices")
            .update({ [claimCol]: null })
            .eq("id", inv.id);

          failed.push({
            invoiceNumber: inv.invoice_number,
            tier,
            error: `Brevo HTTP ${brevoRes.status}: ${errText.slice(0, 200)}`,
          });
        }
      } catch (err) {
        await supabaseAdmin
          .from("invoices")
          .update({ [claimCol]: null })
          .eq("id", inv.id);

        failed.push({
          invoiceNumber: inv.invoice_number,
          tier,
          error: err instanceof Error ? err.message : "Brevo network error",
        });
      } finally {
        clearTimeout(brevoTimer);
      }
    }
  }

  return NextResponse.json(
    {
      asOfDate,
      recipient: finalRecipient,
      sentCount: sent.length,
      skippedCount: skipped.length,
      failedCount: failed.length,
      sent,
      skipped,
      failed,
    },
    { status: failed.length > 0 && sent.length === 0 ? 502 : 200 }
  );
}

export async function POST(req: Request) {
  return handleSendAlerts(req);
}

export async function GET(req: Request) {
  return handleSendAlerts(req);
}
