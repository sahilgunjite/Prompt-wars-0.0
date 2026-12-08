import { NextResponse } from "next/server";
import { sanitizeGroqPayload } from "@/lib/extractSanitizer";
import {
  checkRateLimit,
  getClientIp,
  isSameOriginRequest,
  stripControlChars,
} from "@/lib/rateLimit";
import { parseInvoiceWithRules } from "@/lib/ruleParser";

const MAX_TEXT_LENGTH = 50000;
const GROQ_ENDPOINT = "https://api.groq.com/openai/v1/chat/completions";
const GROQ_MODEL = "openai/gpt-oss-20b";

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
