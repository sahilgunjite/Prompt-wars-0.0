import { NextResponse } from "next/server";
import {
  checkRateLimit,
  getClientIp,
  isSameOriginRequest,
  stripControlChars,
} from "@/lib/rateLimit";
import {
  isValidUdyamFormat,
  normalizeDateToIso,
  parseInvoiceWithRules,
} from "@/lib/ruleParser";
import type {
  ActivityType,
  EnterpriseTier,
  ExtractedInvoiceData,
  ExtractInvoiceResponse,
} from "@/lib/types";

const MAX_TEXT_LENGTH = 50000;
const GROQ_ENDPOINT = "https://api.groq.com/openai/v1/chat/completions";
const GROQ_MODEL = "openai/gpt-oss-20b";

const VALID_TIERS: ReadonlySet<EnterpriseTier> = new Set([
  "Micro",
  "Small",
  "Medium",
  "Unregistered",
  "Unknown",
]);

const VALID_ACTIVITIES: ReadonlySet<ActivityType> = new Set([
  "Manufacturing",
  "Service",
  "Trader",
  "Mixed_Unverified",
  "Unknown",
]);

function sanitizeGroqPayload(
  raw: Record<string, unknown>,
  originalText: string
): ExtractInvoiceResponse {
  const warnings: string[] = [];

  const vendorName =
    typeof raw.vendor_name === "string" && raw.vendor_name.trim()
      ? raw.vendor_name.trim()
      : null;

  const rawUdyam =
    typeof raw.udyam_number === "string" && raw.udyam_number.trim()
      ? raw.udyam_number.trim().toUpperCase()
      : null;

  const udyamFormatValid = isValidUdyamFormat(rawUdyam);
  if (!rawUdyam) {
    warnings.push(
      "No Udyam number extracted; supplier requires manual verification before treating as Eligible."
    );
  } else if (!udyamFormatValid) {
    warnings.push(
      `Extracted Udyam value "${rawUdyam}" failed format check (UDYAM-XX-00-0000000).`
    );
  } else {
    warnings.push(
      "Udyam format is valid, but portal verification is still required before marking Eligible."
    );
  }

  const enterpriseTier: EnterpriseTier =
    typeof raw.enterprise_tier === "string" &&
    VALID_TIERS.has(raw.enterprise_tier as EnterpriseTier)
      ? (raw.enterprise_tier as EnterpriseTier)
      : "Unknown";

  const activityType: ActivityType =
    typeof raw.activity_type === "string" &&
    VALID_ACTIVITIES.has(raw.activity_type as ActivityType)
      ? (raw.activity_type as ActivityType)
      : "Unknown";

  if (enterpriseTier === "Unknown") {
    warnings.push(
      "Enterprise tier not confirmed in text; kept as Unknown for human review."
    );
  }
  if (activityType === "Unknown" || activityType === "Mixed_Unverified") {
    warnings.push("Activity type requires human confirmation before marking Eligible.");
  }

  const invoiceNumber =
    typeof raw.invoice_number === "string" && raw.invoice_number.trim()
      ? raw.invoice_number.trim()
      : null;

  const parsedAmount =
    typeof raw.amount === "number"
      ? raw.amount
      : typeof raw.amount === "string"
        ? Number(raw.amount.replace(/,/g, ""))
        : NaN;
  const amount = Number.isFinite(parsedAmount) && parsedAmount > 0 ? parsedAmount : null;

  const deliveryDate =
    typeof raw.delivery_date === "string" ? normalizeDateToIso(raw.delivery_date) : null;

  const udyamRegistrationDate =
    typeof raw.udyam_registration_date === "string"
      ? normalizeDateToIso(raw.udyam_registration_date)
      : null;

  const rulesRef = parseInvoiceWithRules(originalText);

  const groqHasAgreement = Boolean(raw.has_written_agreement);
  const groqCreditDays =
    typeof raw.agreed_credit_days === "number"
      ? Math.max(0, Math.round(raw.agreed_credit_days))
      : 0;

  // Deterministic cross-check: do not let LLM drop explicit PO / Net-XX terms
  const hasWrittenAgreement = groqHasAgreement || rulesRef.data.has_written_agreement;
  const agreedCreditDays = hasWrittenAgreement
    ? groqCreditDays > 0
      ? groqCreditDays
      : rulesRef.data.agreed_credit_days
    : 0;

  const detectedDefectDispute =
    Boolean(raw.detected_defect_dispute) || rulesRef.data.detected_defect_dispute;
  const defectObjectionDate =
    detectedDefectDispute && typeof raw.defect_objection_date === "string"
      ? normalizeDateToIso(raw.defect_objection_date)
      : null;
  const defectReason =
    detectedDefectDispute &&
    typeof raw.defect_reason === "string" &&
    raw.defect_reason.trim()
      ? raw.defect_reason.trim()
      : null;

  const data: ExtractedInvoiceData = {
    vendor_name: vendorName ?? rulesRef.data.vendor_name,
    udyam_number: rawUdyam ?? rulesRef.data.udyam_number,
    udyam_format_valid: isValidUdyamFormat(rawUdyam ?? rulesRef.data.udyam_number),
    udyam_registration_date:
      udyamRegistrationDate ?? rulesRef.data.udyam_registration_date,
    enterprise_tier: enterpriseTier,
    activity_type: activityType,
    invoice_number: invoiceNumber ?? rulesRef.data.invoice_number,
    amount: amount ?? rulesRef.data.amount,
    delivery_date: deliveryDate ?? rulesRef.data.delivery_date,
    has_written_agreement: hasWrittenAgreement,
    agreed_credit_days: agreedCreditDays,
    detected_defect_dispute: detectedDefectDispute,
    defect_objection_date: defectObjectionDate ?? rulesRef.data.defect_objection_date,
    defect_reason: defectReason ?? rulesRef.data.defect_reason,
  };

  const filledCore = [
    data.vendor_name,
    data.invoice_number,
    data.amount,
    data.delivery_date,
  ].filter((v) => v !== null).length;

  return {
    data,
    source: "groq",
    confidence: filledCore >= 4 && warnings.length <= 1 ? "high" : "medium",
    warnings,
  };
}

export async function POST(req: Request) {
  if (!isSameOriginRequest(req)) {
    return NextResponse.json({ error: "Forbidden origin." }, { status: 403 });
  }

  const rl = checkRateLimit({
    key: `extract:${getClientIp(req)}`,
    maxRequests: 25,
    windowMs: 60_000,
  });
  if (!rl.allowed) {
    return NextResponse.json(
      { error: "Too many extraction requests. Please wait a moment and retry." },
      {
        status: 429,
        headers: { "Retry-After": String(rl.retryAfterSeconds) },
      }
    );
  }

  let body: { text?: unknown; isScannedPdfWithoutText?: unknown };
  try {
    body = await req.json();
  } catch {
    return NextResponse.json({ error: "Invalid JSON payload." }, { status: 400 });
  }

  if (body.isScannedPdfWithoutText === true) {
    return NextResponse.json(
      {
        error:
          "Scanned PDF detected with zero extractable text. Please run OCR or paste the invoice/PO text manually.",
        code: "OCR_REQUIRED",
      },
      { status: 422 }
    );
  }

  if (typeof body.text !== "string" || body.text.trim().length === 0) {
    return NextResponse.json(
      { error: "Please provide invoice or purchase order text to extract." },
      { status: 400 }
    );
  }

  if (body.text.length > MAX_TEXT_LENGTH) {
    return NextResponse.json(
      { error: `Input text exceeds ${MAX_TEXT_LENGTH} character limit.` },
      { status: 413 }
    );
  }

  const text = stripControlChars(body.text).trim();
  const groqApiKey = process.env.GROQ_API_KEY?.trim();

  if (!groqApiKey) {
    const fallback = parseInvoiceWithRules(text);
    fallback.warnings.unshift(
      "GROQ_API_KEY not configured; extracted using deterministic TypeScript rule fallback."
    );
    return NextResponse.json(fallback, { status: 200 });
  }

  const controller = new AbortController();
  const timer = setTimeout(() => controller.abort(), 10000);

  try {
    const systemPrompt = [
      "You are a strict structured extractor for Indian MSME invoices, purchase orders, and quality rejection emails.",
      "Return ONLY valid JSON with these exact keys:",
      "vendor_name (string|null), udyam_number (string|null), udyam_registration_date (YYYY-MM-DD|null),",
      'enterprise_tier ("Micro"|"Small"|"Medium"|"Unregistered"|"Unknown"),',
      'activity_type ("Manufacturing"|"Service"|"Trader"|"Mixed_Unverified"|"Unknown"),',
      "invoice_number (string|null), amount (number|null), delivery_date (YYYY-MM-DD|null),",
      "has_written_agreement (boolean: true if Purchase Order, PO, contract, written agreement, or Net-XX terms exist unless verbal/no written agreement stated), agreed_credit_days (integer >= 0: extract number from Net-90, Net-60, Net-45, Credit Terms, etc.),",
      "detected_defect_dispute (boolean), defect_objection_date (YYYY-MM-DD|null), defect_reason (string|null).",
      'CRITICAL RULES: Never guess enterprise_tier or activity_type from a company name; if not explicitly stated in the text, return "Unknown". Never invent an Udyam number.',
    ].join(" ");

    const groqRes = await fetch(GROQ_ENDPOINT, {
      method: "POST",
      headers: {
        Authorization: `Bearer ${groqApiKey}`,
        "Content-Type": "application/json",
      },
      signal: controller.signal,
      body: JSON.stringify({
        model: GROQ_MODEL,
        temperature: 0,
        response_format: { type: "json_object" },
        messages: [
          { role: "system", content: systemPrompt },
          { role: "user", content: text },
        ],
      }),
    });

    if (!groqRes.ok) {
      const fallback = parseInvoiceWithRules(text);
      fallback.warnings.unshift(
        `Groq returned HTTP ${groqRes.status}; automatically fell back to deterministic rule parser.`
      );
      return NextResponse.json(fallback, { status: 200 });
    }

    const groqJson = (await groqRes.json()) as {
      choices?: Array<{ message?: { content?: string } }>;
    };
    const content = groqJson?.choices?.[0]?.message?.content;
    if (!content) {
      throw new Error("Empty Groq completion content");
    }

    const parsedJson = JSON.parse(content) as Record<string, unknown>;
    const sanitized = sanitizeGroqPayload(parsedJson, text);
    return NextResponse.json(sanitized, { status: 200 });
  } catch {
    const fallback = parseInvoiceWithRules(text);
    fallback.warnings.unshift(
      "Groq request unavailable or returned invalid JSON; automatically fell back to deterministic rule parser."
    );
    return NextResponse.json(fallback, { status: 200 });
  } finally {
    clearTimeout(timer);
  }
}
