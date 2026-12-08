import { describe, it } from "node:test";
import assert from "node:assert/strict";
import { sanitizeGroqPayload } from "../extractSanitizer.ts";

describe("extractSanitizer", () => {
  it("falls back to deterministic rules when Groq returns Unknown tier/activity or drops Net-90 terms", () => {
    const rawText = `
      Purchase Order PO-2027-90
      Supplier: Kaveri Industrial Packaging
      Category: Small Enterprise | Activity: Service
      Udyam: UDYAM-MH-26-0091420
      Invoice No: KIP-2027-108
      Delivery Date: 2027-02-13
      Payment Terms: Net-90 days
      Total Amount: ₹6,50,000
    `;

    const res = sanitizeGroqPayload(
      {
        vendor_name: "Kaveri Industrial Packaging",
        udyam_number: "udyam-mh-26-0091420",
        enterprise_tier: "Unknown",
        activity_type: "Unknown",
        invoice_number: "KIP-2027-108",
        amount: "6,50,000",
        delivery_date: "2027-02-13",
        has_written_agreement: false,
        agreed_credit_days: 0,
      },
      rawText
    );

    assert.equal(res.source, "groq");
    assert.equal(res.data.udyam_number, "UDYAM-MH-26-0091420");
    assert.equal(res.data.udyam_format_valid, true);
    assert.equal(res.data.enterprise_tier, "Small");
    assert.equal(res.data.activity_type, "Service");
    assert.equal(res.data.has_written_agreement, true);
    assert.equal(res.data.agreed_credit_days, 90);
    assert.equal(res.data.amount, 650000);
  });

  it("warns when Udyam syntax is malformed and preserves explicit Groq tier", () => {
    const res = sanitizeGroqPayload(
      {
        vendor_name: "Local Traders Co",
        udyam_number: "UDYAM-BAD-123",
        enterprise_tier: "Micro",
        activity_type: "Trader",
        invoice_number: "LT-01",
        amount: 45000,
        delivery_date: "2027-03-01",
      },
      "Vendor: Local Traders Co"
    );

    assert.equal(res.data.udyam_format_valid, false);
    assert.equal(res.data.enterprise_tier, "Micro");
    assert.equal(res.data.activity_type, "Trader");
    assert.ok(res.warnings.some((w) => w.includes("failed format check")));
  });
});
