import { describe, it } from "node:test";
import assert from "node:assert/strict";
import {
  isValidUdyamFormat,
  normalizeDateToIso,
  parseInvoiceWithRules,
} from "../ruleParser.ts";

describe("ruleParser", () => {
  it("validates strict UDYAM-XX-00-0000000 syntax", () => {
    assert.equal(isValidUdyamFormat("UDYAM-MH-26-0048291"), true);
    assert.equal(isValidUdyamFormat("udyam-mh-26-0048291"), true);
    assert.equal(isValidUdyamFormat("UDYAM-MH-26-12345"), false);
    assert.equal(isValidUdyamFormat(null), false);
  });

  it("normalizes ISO, DMY, and text dates accurately", () => {
    assert.equal(normalizeDateToIso("2027-02-13"), "2027-02-13");
    assert.equal(normalizeDateToIso("13/02/2027"), "2027-02-13");
    assert.equal(normalizeDateToIso("18 March 2027"), "2027-03-18");
    assert.equal(normalizeDateToIso("31/02/2027"), null);
  });

  it("extracts explicit PO fields without guessing unstated tier/activity", () => {
    const res = parseInvoiceWithRules(`
      Purchase Order PO-2027-88
      Supplier: Deccan Precision Gears Pvt Ltd
      Invoice No: DPG-2027-412
      Delivery Date: 14/02/2027
      Payment Terms: Net-90
      Total Amount: ₹7,45,000
      Udyam: UDYAM-KA-08-0055123
    `);

    assert.equal(res.source, "rules_fallback");
    assert.equal(res.data.vendor_name, "Deccan Precision Gears Pvt Ltd");
    assert.equal(res.data.udyam_number, "UDYAM-KA-08-0055123");
    assert.equal(res.data.udyam_format_valid, true);
    assert.equal(res.data.enterprise_tier, "Unknown");
    assert.equal(res.data.activity_type, "Unknown");
    assert.equal(res.data.invoice_number, "DPG-2027-412");
    assert.equal(res.data.amount, 745000);
    assert.equal(res.data.delivery_date, "2027-02-14");
    assert.equal(res.data.has_written_agreement, true);
    assert.equal(res.data.agreed_credit_days, 90);
    assert.ok(res.warnings.length >= 2);
  });

  it("extracts explicit tier, activity, and defect rejection signals", () => {
    const res = parseInvoiceWithRules(`
      Vendor: Shree Castings Pvt Ltd (Micro Enterprise, Manufacturing)
      Udyam: UDYAM-MH-26-0031105
      Invoice No: SHR-2027-0309
      Delivery Date: 2027-03-03
      Amount: INR 4,80,000
      Subject: Quality Rejection Memo - Tolerance deviation
      Objection Date: 2027-03-11
      Reason: Bore diameter out of spec by 0.09mm
    `);

    assert.equal(res.data.enterprise_tier, "Micro");
    assert.equal(res.data.activity_type, "Manufacturing");
    assert.equal(res.data.detected_defect_dispute, true);
    assert.equal(res.data.defect_objection_date, "2027-03-11");
    assert.match(res.data.defect_reason ?? "", /Bore diameter/i);
  });
});
