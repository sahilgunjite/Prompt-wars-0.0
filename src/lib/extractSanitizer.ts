import {
  isValidUdyamFormat,
  normalizeDateToIso,
  parseInvoiceWithRules,
} from "./ruleParser.ts";
import type {
  ActivityType,
  EnterpriseTier,
  ExtractedInvoiceData,
  ExtractInvoiceResponse,
} from "./types.ts";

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

/**
 * Normalizes and validates raw Groq JSON extraction against deterministic rules
 * so explicit contractual terms, Udyam formats, and classifications are never dropped.
 */
export function sanitizeGroqPayload(
  raw: Record<string, unknown>,
  originalText: string
): ExtractInvoiceResponse {
  const warnings: string[] = [];
  const rulesRef = parseInvoiceWithRules(originalText);

  const vendorName =
    typeof raw.vendor_name === "string" && raw.vendor_name.trim()
      ? raw.vendor_name.trim()
      : null;

  const rawUdyam =
    typeof raw.udyam_number === "string" && raw.udyam_number.trim()
      ? raw.udyam_number.trim().toUpperCase()
      : null;

  const resolvedUdyam = rawUdyam ?? rulesRef.data.udyam_number;
  const udyamFormatValid = isValidUdyamFormat(resolvedUdyam);

  if (!resolvedUdyam) {
    warnings.push(
      "No Udyam number extracted; supplier requires manual verification before treating as Eligible."
    );
  } else if (!udyamFormatValid) {
    warnings.push(
      `Extracted Udyam value "${resolvedUdyam}" failed format check (UDYAM-XX-00-0000000).`
    );
  } else {
    warnings.push(
      "Udyam format is valid, but portal verification is still required before marking Eligible."
    );
  }

  const groqTier: EnterpriseTier =
    typeof raw.enterprise_tier === "string" &&
    VALID_TIERS.has(raw.enterprise_tier as EnterpriseTier)
      ? (raw.enterprise_tier as EnterpriseTier)
      : "Unknown";

  const groqActivity: ActivityType =
    typeof raw.activity_type === "string" &&
    VALID_ACTIVITIES.has(raw.activity_type as ActivityType)
      ? (raw.activity_type as ActivityType)
      : "Unknown";

  const enterpriseTier: EnterpriseTier =
    groqTier !== "Unknown" ? groqTier : rulesRef.data.enterprise_tier;
  const activityType: ActivityType =
    groqActivity !== "Unknown" ? groqActivity : rulesRef.data.activity_type;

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
    udyam_number: resolvedUdyam,
    udyam_format_valid: udyamFormatValid,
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
