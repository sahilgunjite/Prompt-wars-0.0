import type {
  ActivityType,
  EnterpriseTier,
  ExtractedInvoiceData,
  ExtractInvoiceResponse,
} from "./types";

export const UDYAM_REGEX = /^UDYAM-[A-Z]{2}-[0-9]{2}-[0-9]{7}$/;
const UDYAM_SEARCH_REGEX = /\bUDYAM-[A-Z]{2}-\d{2}-\d{7}\b/i;
const UDYAM_LOOSE_REGEX = /\bUDYAM-[A-Z0-9-]{4,}\b/i;

const MONTH_MAP: Record<string, string> = {
  jan: "01",
  january: "01",
  feb: "02",
  february: "02",
  mar: "03",
  march: "03",
  apr: "04",
  april: "04",
  may: "05",
  jun: "06",
  june: "06",
  jul: "06",
  july: "07",
  aug: "08",
  august: "08",
  sep: "09",
  sept: "09",
  september: "09",
  oct: "10",
  october: "10",
  nov: "11",
  november: "11",
  dec: "12",
  december: "12",
};
// Fix jul -> 07
MONTH_MAP.jul = "07";

export function isValidUdyamFormat(udyam: string | null | undefined): boolean {
  if (!udyam) return false;
  return UDYAM_REGEX.test(udyam.trim().toUpperCase());
}

export function normalizeDateToIso(raw: string | null | undefined): string | null {
  if (!raw) return null;
  const s = raw.trim();

  // YYYY-MM-DD or YYYY/MM/DD
  const isoMatch = s.match(/\b(\d{4})[-/](\d{1,2})[-/](\d{1,2})\b/);
  if (isoMatch) {
    const [, y, m, d] = isoMatch;
    return validateIsoDate(Number(y), Number(m), Number(d));
  }

  // DD-MM-YYYY or DD/MM/YYYY
  const dmyMatch = s.match(/\b(\d{1,2})[-/](\d{1,2})[-/](\d{4})\b/);
  if (dmyMatch) {
    const [, d, m, y] = dmyMatch;
    return validateIsoDate(Number(y), Number(m), Number(d));
  }

  // DD Month YYYY (e.g. 14 Feb 2027 or 14 February 2027)
  const dMonY = s.match(
    /\b(\d{1,2})\s+(Jan(?:uary)?|Feb(?:ruary)?|Mar(?:ch)?|Apr(?:il)?|May|Jun(?:e)?|Jul(?:y)?|Aug(?:ust)?|Sep(?:t(?:ember)?)?|Oct(?:ober)?|Nov(?:ember)?|Dec(?:ember)?)[,\s]+(\d{4})\b/i
  );
  if (dMonY) {
    const d = Number(dMonY[1]);
    const m = Number(MONTH_MAP[dMonY[2].toLowerCase()]);
    const y = Number(dMonY[3]);
    return validateIsoDate(y, m, d);
  }

  // Month DD, YYYY (e.g. March 11, 2027)
  const monDY = s.match(
    /\b(Jan(?:uary)?|Feb(?:ruary)?|Mar(?:ch)?|Apr(?:il)?|May|Jun(?:e)?|Jul(?:y)?|Aug(?:ust)?|Sep(?:t(?:ember)?)?|Oct(?:ober)?|Nov(?:ember)?|Dec(?:ember)?)\s+(\d{1,2})[,\s]+(\d{4})\b/i
  );
  if (monDY) {
    const m = Number(MONTH_MAP[monDY[1].toLowerCase()]);
    const d = Number(monDY[2]);
    const y = Number(monDY[3]);
    return validateIsoDate(y, m, d);
  }

  return null;
}

function validateIsoDate(year: number, month: number, day: number): string | null {
  if (
    !Number.isInteger(year) ||
    !Number.isInteger(month) ||
    !Number.isInteger(day) ||
    year < 2000 ||
    year > 2100 ||
    month < 1 ||
    month > 12 ||
    day < 1 ||
    day > 31
  ) {
    return null;
  }
  const dt = new Date(Date.UTC(year, month - 1, day));
  if (
    dt.getUTCFullYear() !== year ||
    dt.getUTCMonth() !== month - 1 ||
    dt.getUTCDate() !== day
  ) {
    return null;
  }
  return `${String(year).padStart(4, "0")}-${String(month).padStart(2, "0")}-${String(day).padStart(2, "0")}`;
}

function parseAmount(text: string): number | null {
  const labeledMatch = text.match(
    /(?:Total\s+Amount|Invoice\s+Amount|Grand\s+Total|Payable|Amount|Bill\s+Value|PO\s+Value)\s*[:\-]?\s*(?:INR|Rs\.?|₹)?\s*([\d,]+(?:\.\d{1,2})?)/i
  );
  if (labeledMatch) {
    const num = Number(labeledMatch[1].replace(/,/g, ""));
    if (Number.isFinite(num) && num > 0) return num;
  }

  const currencyMatch = text.match(/(?:₹|INR|Rs\.?)\s*([\d,]+(?:\.\d{1,2})?)/i);
  if (currencyMatch) {
    const num = Number(currencyMatch[1].replace(/,/g, ""));
    if (Number.isFinite(num) && num > 0) return num;
  }

  return null;
}

function extractEnterpriseTier(text: string): EnterpriseTier {
  if (/\b(?:unregistered|non-?udyam|no udyam)\b/i.test(text)) {
    return "Unregistered";
  }
  if (
    /\b(?:micro\s+enterprise|category\s*[:\-]?\s*micro|tier\s*[:\-]?\s*micro|\bmicro\b(?=\s+(?:manufacturing|service|supplier|vendor|msme|unit)))\b/i.test(
      text
    )
  ) {
    return "Micro";
  }
  if (
    /\b(?:small\s+enterprise|category\s*[:\-]?\s*small|tier\s*[:\-]?\s*small|\bsmall\b(?=\s+(?:manufacturing|service|supplier|vendor|msme|unit)))\b/i.test(
      text
    )
  ) {
    return "Small";
  }
  if (
    /\b(?:medium\s+enterprise|category\s*[:\-]?\s*medium|tier\s*[:\-]?\s*medium|\bmedium\b(?=\s+(?:manufacturing|service|supplier|vendor|msme|unit)))\b/i.test(
      text
    )
  ) {
    return "Medium";
  }
  return "Unknown";
}

function extractActivityType(text: string): ActivityType {
  const hasMfg = /\b(?:manufacturing|manufacturer)\b/i.test(text);
  const hasService = /\b(?:services?|service\s+provider|job\s+work)\b/i.test(text);
  const hasTrader = /\b(?:trader|trading|wholesale|retail(?:er)?)\b/i.test(text);

  const matches = [hasMfg, hasService, hasTrader].filter(Boolean).length;
  if (matches > 1) return "Mixed_Unverified";
  if (hasTrader) return "Trader";
  if (hasMfg) return "Manufacturing";
  if (hasService) return "Service";
  return "Unknown";
}

export function parseInvoiceWithRules(rawText: string): ExtractInvoiceResponse {
  const text = rawText.trim();
  const warnings: string[] = [];

  // Vendor name: only explicit label or M/s prefix; never guess tier/activity from name
  const vendorMatch = text.match(
    /(?:Vendor|Supplier|Seller|From|Billed\s+By)\s*(?:Name)?\s*[:\-]\s*([^\n\r(|]+?)(?:\s*\(|\s*\||$|\r?\n)/i
  );
  const msMatch = text.match(
    /\bM\/s\.?\s+([A-Z][A-Za-z0-9&.,\s-]{2,60}?)(?:\r?\n|,|\(|$)/
  );
  const vendorName = (vendorMatch?.[1] ?? msMatch?.[1] ?? "").trim() || null;

  // Udyam number
  const exactUdyam = text.match(UDYAM_SEARCH_REGEX)?.[0]?.toUpperCase() ?? null;
  const looseUdyam = !exactUdyam ? (text.match(UDYAM_LOOSE_REGEX)?.[0] ?? null) : null;
  const udyamNumber = exactUdyam ?? looseUdyam;
  const udyamFormatValid = isValidUdyamFormat(udyamNumber);

  if (!udyamNumber) {
    warnings.push(
      "No Udyam registration number detected; supplier eligibility remains Pending Verification."
    );
  } else if (!udyamFormatValid) {
    warnings.push(
      `Detected Udyam text "${udyamNumber}" does not match UDYAM-XX-00-0000000 format.`
    );
  } else {
    warnings.push(
      "Udyam format is syntactically valid, but portal verification is still required before marking Eligible."
    );
  }

  const udyamDateMatch = text.match(
    /(?:Udyam\s+(?:Reg(?:istration)?|Effective)\s+Date|Registered\s+On)\s*[:\-]\s*([^\n\r]+)/i
  );
  const udyamRegistrationDate = normalizeDateToIso(udyamDateMatch?.[1]);

  const enterpriseTier = extractEnterpriseTier(text);
  if (enterpriseTier === "Unknown") {
    warnings.push(
      "Enterprise tier (Micro/Small/Medium) not explicitly stated; left as Unknown."
    );
  }

  const activityType = extractActivityType(text);
  if (activityType === "Unknown") {
    warnings.push(
      "Major activity (Manufacturing/Service/Trader) not explicitly stated; left as Unknown."
    );
  } else if (activityType === "Mixed_Unverified") {
    warnings.push(
      "Multiple activity keywords detected; marked Mixed_Unverified for manual review."
    );
  }

  const invMatch = text.match(
    /(?:Invoice\s*(?:No\.?|Number|#)|Bill\s*(?:No\.?|#)|Inv\s*(?:No\.?|#)|Ref(?:erence)?\s*(?:No\.?|#))\s*[:\-]?\s*([A-Z0-9][A-Z0-9/_-]{2,30})/i
  );
  const invoiceNumber = invMatch?.[1]?.trim() ?? null;

  const amount = parseAmount(text);
  if (amount === null) {
    warnings.push("Could not confidently extract invoice amount.");
  }

  const deliveryMatch = text.match(
    /(?:Delivery\s+Date|Date\s+of\s+Delivery|Delivered\s+On|Challan\s+Date|Goods\s+Received(?:\s+On)?|Supply\s+Date)\s*[:\-]\s*([^\n\r;]+)/i
  );
  const fallbackDateMatch = text.match(/(?:Invoice\s+Date|Date)\s*[:\-]\s*([^\n\r;]+)/i);
  const deliveryDate =
    normalizeDateToIso(deliveryMatch?.[1]) ?? normalizeDateToIso(fallbackDateMatch?.[1]);
  if (!deliveryDate) {
    warnings.push(
      "Delivery / acceptance date not found; please enter delivery date manually."
    );
  }

  // Agreement & credit days
  const hasExplicitNoAgreement =
    /\b(?:no\s+written\s+agreement|verbal\s+order|oral\s+order|unwritten\s+order|phone\s+order)\b/i.test(
      text
    );
  const netDaysMatch = text.match(
    /(?:Net[-\s]?(\d{1,3})|Credit\s+(?:Period|Terms?)\s*[:\-]?\s*(\d{1,3})\s*days?|Payment\s+Terms?\s*[:\-]?\s*(?:Net[-\s]?)?(\d{1,3})\s*days?|within\s+(\d{1,3})\s*days?)/i
  );
  const extractedDays = Number(
    netDaysMatch?.[1] ?? netDaysMatch?.[2] ?? netDaysMatch?.[3] ?? netDaysMatch?.[4] ?? 0
  );
  const hasWrittenContext =
    !hasExplicitNoAgreement &&
    (Boolean(netDaysMatch) ||
      /\b(?:purchase\s+order|PO\b|written\s+agreement|contract|agreement)\b/i.test(text));

  const agreedCreditDays = hasWrittenContext
    ? extractedDays > 0
      ? extractedDays
      : 45
    : 0;

  // Defect objection / quality rejection detection
  const detectedDefectDispute =
    /\b(?:defect\s+objection|quality\s+rejection|rejection\s+memo|non[-\s]?conformance|rejected\s+lot|tolerance\s+deviation|written\s+objection|defective\s+goods)\b/i.test(
      text
    );

  let defectObjectionDate: string | null = null;
  let defectReason: string | null = null;
  if (detectedDefectDispute) {
    const objDateMatch = text.match(
      /(?:Objection\s+Date|Rejection\s+Date|Dispute\s+Date|Raised\s+On|Email\s+Date)\s*[:\-]\s*([^\n\r;]+)/i
    );
    defectObjectionDate = normalizeDateToIso(objDateMatch?.[1]);

    const reasonMatch =
      text.match(/(?:Defect\s+Reason|Rejection\s+Reason|Reason)\s*[:\-]\s*([^\n\r]+)/i) ??
      text.match(/(?:Issue|Subject)\s*[:\-]\s*([^\n\r]+)/i);
    defectReason =
      reasonMatch?.[1]?.trim() ??
      "Quality / defect objection detected in uploaded document; verify 15-day Sec. 2(b) window.";
  }

  const data: ExtractedInvoiceData = {
    vendor_name: vendorName,
    udyam_number: udyamNumber,
    udyam_format_valid: udyamFormatValid,
    udyam_registration_date: udyamRegistrationDate,
    enterprise_tier: enterpriseTier,
    activity_type: activityType,
    invoice_number: invoiceNumber,
    amount,
    delivery_date: deliveryDate,
    has_written_agreement: hasWrittenContext,
    agreed_credit_days: agreedCreditDays,
    detected_defect_dispute: detectedDefectDispute,
    defect_objection_date: defectObjectionDate,
    defect_reason: defectReason,
  };

  const filledCore = [vendorName, invoiceNumber, amount, deliveryDate].filter(
    (v) => v !== null
  ).length;
  const confidence = filledCore >= 4 ? "medium" : "low";

  return {
    data,
    source: "rules_fallback",
    confidence,
    warnings,
  };
}
