import { describe, it } from "node:test";
import assert from "node:assert/strict";
import {
  computeSection16Interest,
  getFyEndDate,
  runLiquidityArbitrage,
  solveZeroOneKnapsack,
} from "../arbitrage.ts";
import type { Invoice, RbiBankRate, Vendor } from "../types.ts";

const SAMPLE_RATES: RbiBankRate[] = [
  {
    id: "r1",
    rate_percent: 6.25,
    effective_from: "2026-12-04",
    effective_to: null,
    source_url: "https://www.rbi.org.in",
    verified_at: "2026-12-04T00:00:00Z",
    verification_status: "VERIFIED",
  },
];

function makeVendor(overrides: Partial<Vendor> = {}): Vendor {
  return {
    id: "v1",
    company_id: "c1",
    name: "Vendor",
    udyam_number: "UDYAM-MH-26-0048291",
    udyam_format_valid: true,
    udyam_registration_date: "2021-01-01",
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
    invoice_number: "INV-1",
    amount: 100000,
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
    rule_applied_note: "Contractual Credit (45d)",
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

describe("0/1 Knapsack & Arbitrage Engine", () => {
  it("computes Indian FY end dates accurately", () => {
    assert.equal(getFyEndDate("2027-03-23"), "2027-03-31");
    assert.equal(getFyEndDate("2026-04-01"), "2027-03-31");
    assert.equal(getFyEndDate("2026-03-31"), "2026-03-31");
  });

  it("picks [6.5L + 5L = 11.5L] over failing on 12L when budget is 11.5L", () => {
    const chosen = solveZeroOneKnapsack(
      [
        { id: "a12", amount: 1200000, taxImpact: 302016, deadline: "2027-03-27" },
        { id: "b65", amount: 650000, taxImpact: 163592, deadline: "2027-03-30" },
        { id: "c50", amount: 500000, taxImpact: 125840, deadline: "2027-03-31" },
      ],
      1150000
    );
    assert.deepEqual([...chosen].sort(), ["b65", "c50"]);
  });

  it("allocates ₹13L to Apex only, and ₹18.5L to both Apex & Kaveri", () => {
    const invoices: Invoice[] = [
      makeInvoice({
        id: "apex",
        invoice_number: "APX-2027-0118",
        amount: 1200000,
        final_statutory_payment_deadline: "2027-03-27",
        interest_commencement_date: "2027-03-28",
      }),
      makeInvoice({
        id: "kaveri",
        invoice_number: "KAV-2027-0402",
        amount: 650000,
        final_statutory_payment_deadline: "2027-03-30",
        interest_commencement_date: "2027-03-31",
        vendor: makeVendor({
          id: "v2",
          enterprise_tier: "Small",
          activity_type: "Service",
        }),
      }),
      makeInvoice({
        id: "vega",
        invoice_number: "VEG-2027-0881",
        amount: 520000,
        final_statutory_payment_deadline: "2027-05-02",
        interest_commencement_date: "2027-05-03",
      }),
      makeInvoice({
        id: "shree",
        invoice_number: "SHR-2027-0309",
        amount: 480000,
        status: "Disputed",
        final_statutory_payment_deadline: null,
        interest_commencement_date: null,
      }),
      makeInvoice({
        id: "bharat",
        invoice_number: "BHF-2027-0915",
        amount: 900000,
        final_statutory_payment_deadline: "2027-04-01",
        vendor: makeVendor({
          id: "v5",
          enterprise_tier: "Medium",
          supplier_eligibility_status: "Not_Eligible",
          is_43bh_eligible: false,
        }),
      }),
    ];

    const res13 = runLiquidityArbitrage({
      invoices,
      availableCashBudget: 1300000,
      taxSlabRate: 25.17,
      taxRegime: "ITA_2025_37_2_G",
      rbiRates: SAMPLE_RATES,
      rbiOverrideRate: null,
      asOfDate: "2027-03-23",
    });

    assert.equal(res13.allocations.apex.category, "Pay Now");
    assert.equal(res13.allocations.kaveri.category, "Unfunded Risk");
    assert.equal(res13.allocations.vega.category, "Safe to Defer");
    assert.equal(res13.allocations.shree.category, "Disputed");
    assert.equal(res13.allocations.bharat.category, "Exempt");
    assert.equal(res13.cashAllocated, 1200000);

    const res185 = runLiquidityArbitrage({
      invoices,
      availableCashBudget: 1850000,
      taxSlabRate: 25.17,
      taxRegime: "ITA_2025_37_2_G",
      rbiRates: SAMPLE_RATES,
      rbiOverrideRate: null,
      asOfDate: "2027-03-23",
    });

    assert.equal(res185.allocations.apex.category, "Pay Now");
    assert.equal(res185.allocations.kaveri.category, "Pay Now");
    assert.equal(res185.estimatedTaxImpactProtected, 465645);
    assert.equal(res185.unfundedTaxExposure, 0);
  });

  it("computes Sec. 16 monthly rests nominal 18.75% vs effective annualized 20.45%", () => {
    const inv = makeInvoice({
      amount: 1000000,
      interest_commencement_date: "2027-02-01",
    });
    const breakdown = computeSection16Interest({
      invoice: inv,
      rbiRates: SAMPLE_RATES,
      rbiOverrideRate: null,
      asOfDate: "2027-03-02", // 30 days inclusive
    });
    assert.equal(breakdown.activeRbiRatePercent, 6.25);
    assert.equal(breakdown.nominalAnnualRatePercent, 18.75);
    assert.ok(breakdown.effectiveAnnualizedRatePercent > 20.44);
    assert.equal(breakdown.actualAccruedInterest, 15625); // 10,00,000 * (0.1875/12) = 15,625
  });

  it("handles N > 25 scaled DP fallback, zero budget, Paid, and Pending_Verification states", () => {
    const largeSet = Array.from({ length: 30 }, (_, idx) => ({
      id: `inv-${idx}`,
      amount: 50000 + idx * 10000,
      taxImpact: (50000 + idx * 10000) * 0.2517,
      deadline: "2027-03-30",
    }));
    const chosen = solveZeroOneKnapsack(largeSet, 500000);
    assert.ok(chosen.size > 0);
    const totalSpent = largeSet
      .filter((i) => chosen.has(i.id))
      .reduce((s, i) => s + i.amount, 0);
    assert.ok(totalSpent <= 500000);

    assert.equal(solveZeroOneKnapsack(largeSet, 0).size, 0);

    const mixed = runLiquidityArbitrage({
      invoices: [
        makeInvoice({ id: "p1", status: "Paid", paid_date: "2027-03-20" }),
        makeInvoice({
          id: "u1",
          vendor: makeVendor({
            supplier_eligibility_status: "Pending_Verification",
            is_43bh_eligible: false,
          }),
        }),
      ],
      availableCashBudget: 1000000,
      taxSlabRate: 25.17,
      taxRegime: "ITA_1961_43BH",
      rbiRates: SAMPLE_RATES,
      rbiOverrideRate: 7.0,
      asOfDate: "2027-03-23",
    });

    assert.equal(mixed.allocations.p1.category, "Paid");
    assert.equal(mixed.allocations.u1.category, "Pending Verification");
    assert.equal(mixed.isRbiOverride, true);
    assert.equal(mixed.nominalSec16RatePercent, 21);
  });
});
