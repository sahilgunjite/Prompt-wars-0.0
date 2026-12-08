import { describe, it } from "node:test";
import assert from "node:assert/strict";
import {
  formatCompactLakhs,
  getInvoiceStatusPill,
  getPlainEnglishRule,
} from "../invoiceStatus.ts";
import type { Invoice, Vendor } from "../types.ts";

function makeVendor(overrides: Partial<Vendor> = {}): Vendor {
  return {
    id: "v1",
    company_id: "c1",
    name: "Test Vendor",
    udyam_number: "UDYAM-MH-26-0048291",
    udyam_format_valid: true,
    udyam_registration_date: "2022-01-01",
    enterprise_tier: "Micro",
    activity_type: "Manufacturing",
    supplier_eligibility_status: "Eligible",
    eligibility_reason: null,
    eligibility_source: "Test",
    eligibility_verified_at: "2027-01-01T00:00:00Z",
    is_43bh_eligible: true,
    created_at: "2027-01-01T00:00:00Z",
    ...overrides,
  };
}

function makeInvoice(overrides: Partial<Invoice> = {}): Invoice {
  return {
    id: "i1",
    company_id: "c1",
    vendor_id: "v1",
    invoice_number: "INV-100",
    amount: 500000,
    delivery_date: "2027-02-10",
    written_objection_date: null,
    objection_resolution_date: null,
    deemed_acceptance_date: "2027-02-10",
    acceptance_date: "2027-02-10",
    statutory_appointed_day: "2027-02-26",
    has_written_agreement: true,
    agreed_credit_days: 45,
    final_statutory_payment_deadline: "2027-03-27",
    interest_commencement_date: "2027-03-28",
    rule_applied_note: null,
    status: "Pending",
    paid_date: null,
    alert_15d_sent: false,
    alert_15d_claimed_at: null,
    alert_5d_sent: false,
    alert_5d_claimed_at: null,
    created_at: "2027-02-10T00:00:00Z",
    vendor: makeVendor(),
    ...overrides,
  };
}

describe("invoiceStatus helpers", () => {
  it("formats compact lakhs and sub-lakh currency", () => {
    assert.equal(formatCompactLakhs(1200000), "₹12.00L");
    assert.equal(formatCompactLakhs(45000), "₹45,000");
  });

  it("classifies status pills across Paid, Disputed, Exempt, Review, Critical, Due<15d, and Scheduled", () => {
    assert.equal(
      getInvoiceStatusPill(makeInvoice({ status: "Paid" }), "2027-03-23").label,
      "Paid"
    );
    assert.equal(
      getInvoiceStatusPill(makeInvoice({ status: "Disputed" }), "2027-03-23").label,
      "Disputed"
    );
    assert.equal(
      getInvoiceStatusPill(
        makeInvoice({
          vendor: makeVendor({
            supplier_eligibility_status: "Not_Eligible",
            is_43bh_eligible: false,
          }),
        }),
        "2027-03-23"
      ).label,
      "Exempt"
    );
    assert.equal(
      getInvoiceStatusPill(
        makeInvoice({
          vendor: makeVendor({
            supplier_eligibility_status: "Pending_Verification",
            is_43bh_eligible: false,
          }),
        }),
        "2027-03-23"
      ).label,
      "Review"
    );
    assert.equal(
      getInvoiceStatusPill(
        makeInvoice({ final_statutory_payment_deadline: "2027-03-27" }),
        "2027-03-23"
      ).label,
      "Critical < 7d"
    );
    assert.equal(
      getInvoiceStatusPill(
        makeInvoice({ final_statutory_payment_deadline: "2027-03-30" }),
        "2027-03-23"
      ).label,
      "Due < 15d"
    );
    assert.equal(
      getInvoiceStatusPill(
        makeInvoice({ final_statutory_payment_deadline: "2027-05-02" }),
        "2027-03-23"
      ).label,
      "Scheduled"
    );
  });

  it("produces plain-English rule labels with statutory tooltips", () => {
    const net90 = getPlainEnglishRule(makeInvoice({ agreed_credit_days: 90 }));
    assert.equal(net90.label, "90d contract cut to 45d by law");
    assert.match(net90.tooltip, /Section 15 MSMED Act/);

    const unwritten = getPlainEnglishRule(
      makeInvoice({ has_written_agreement: false, agreed_credit_days: 0 })
    );
    assert.equal(unwritten.label, "15-Day Unwritten Rule");
  });
});
