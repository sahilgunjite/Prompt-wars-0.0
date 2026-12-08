import type {
  AllocationCategory,
  InterestBreakdown,
  Invoice,
  InvoiceAllocation,
  RbiBankRate,
  TaxRegime,
} from "./types";

export const DEFAULT_DEMO_AS_OF_DATE = "2027-03-23";

export function addDaysIso(isoDate: string, days: number): string {
  const dt = new Date(`${isoDate}T00:00:00Z`);
  dt.setUTCDate(dt.getUTCDate() + days);
  return dt.toISOString().slice(0, 10);
}

export function diffDaysIso(fromIso: string, toIso: string): number {
  const fromMs = Date.parse(`${fromIso}T00:00:00Z`);
  const toMs = Date.parse(`${toIso}T00:00:00Z`);
  return Math.round((toMs - fromMs) / 86400000);
}

export function getFyEndDate(asOfDate: string): string {
  const year = Number(asOfDate.slice(0, 4));
  const month = Number(asOfDate.slice(5, 7));
  const fyEndYear = month >= 4 ? year + 1 : year;
  return `${fyEndYear}-03-31`;
}

export function resolveRbiBankRate(
  rates: RbiBankRate[],
  asOfDate: string,
  overrideRate: number | null
): {
  ratePercent: number;
  effectiveFrom: string | null;
  sourceUrl: string | null;
  isOverride: boolean;
} {
  if (overrideRate !== null && Number.isFinite(overrideRate) && overrideRate > 0) {
    return {
      ratePercent: overrideRate,
      effectiveFrom: null,
      sourceUrl: "Manual Scenario Override",
      isOverride: true,
    };
  }

  const sorted = [...rates].sort((a, b) =>
    b.effective_from.localeCompare(a.effective_from)
  );
  const match =
    sorted.find(
      (r) =>
        r.effective_from <= asOfDate &&
        (r.effective_to === null || r.effective_to >= asOfDate)
    ) ?? sorted[0];

  return {
    ratePercent: match?.rate_percent ?? 6.25,
    effectiveFrom: match?.effective_from ?? "2026-12-04",
    sourceUrl: match?.source_url ?? "https://www.rbi.org.in",
    isOverride: false,
  };
}

function compoundMonthlyRests(
  principal: number,
  annualNominalPercent: number,
  days: number
): number {
  if (principal <= 0 || annualNominalPercent <= 0 || days <= 0) return 0;
  const monthlyRate = annualNominalPercent / 100 / 12;
  const fullMonths = Math.floor(days / 30);
  const remainderDays = days % 30;
  const factor =
    Math.pow(1 + monthlyRate, fullMonths) *
    (1 + monthlyRate * (remainderDays / 30));
  return Math.round(principal * (factor - 1) * 100) / 100;
}

export function computeSection16Interest(params: {
  invoice: Invoice;
  rbiRates: RbiBankRate[];
  rbiOverrideRate: number | null;
  asOfDate: string;
}): InterestBreakdown {
  const { invoice, rbiRates, rbiOverrideRate, asOfDate } = params;
  const rateAnchorDate = invoice.interest_commencement_date ?? asOfDate;
  const resolved = resolveRbiBankRate(rbiRates, rateAnchorDate, rbiOverrideRate);

  const nominalAnnual = Number((resolved.ratePercent * 3).toFixed(4));
  const monthlyRate = nominalAnnual / 100 / 12;
  const effectiveAnnual = Number(
    ((Math.pow(1 + monthlyRate, 12) - 1) * 100).toFixed(4)
  );

  const tier = invoice.vendor?.enterprise_tier;
  const activity = invoice.vendor?.activity_type;
  const isMseSec16Covered =
    invoice.vendor?.is_43bh_eligible === true ||
    ((tier === "Micro" || tier === "Small") &&
      (activity === "Manufacturing" || activity === "Service") &&
      invoice.vendor?.supplier_eligibility_status !== "Not_Eligible");

  if (!isMseSec16Covered || !invoice.interest_commencement_date) {
    return {
      actualAccruedInterest: 0,
      projectedInterest: 0,
      totalEstimatedInterest: 0,
      nominalAnnualRatePercent: nominalAnnual,
      effectiveAnnualizedRatePercent: effectiveAnnual,
      activeRbiRatePercent: resolved.ratePercent,
      rateEffectiveFrom: resolved.effectiveFrom,
      rateSourceUrl: resolved.sourceUrl,
      isOverride: resolved.isOverride,
      daysOverdue: 0,
    };
  }

  const actualEndDate =
    invoice.status === "Paid" && invoice.paid_date ? invoice.paid_date : asOfDate;
  const actualDays = Math.max(
    0,
    diffDaysIso(invoice.interest_commencement_date, actualEndDate) +
      (actualEndDate >= invoice.interest_commencement_date ? 1 : 0)
  );

  const actualAccrued = compoundMonthlyRests(
    invoice.amount,
    nominalAnnual,
    actualDays
  );

  let projectedOnly = 0;
  if (invoice.status === "Pending") {
    const horizonEnd = addDaysIso(asOfDate, 30);
    const horizonDays = Math.max(
      0,
      diffDaysIso(invoice.interest_commencement_date, horizonEnd) +
        (horizonEnd >= invoice.interest_commencement_date ? 1 : 0)
    );
    const totalHorizonInterest = compoundMonthlyRests(
      invoice.amount,
      nominalAnnual,
      horizonDays
    );
    projectedOnly = Math.max(
      0,
      Math.round((totalHorizonInterest - actualAccrued) * 100) / 100
    );
  }

  return {
    actualAccruedInterest: actualAccrued,
    projectedInterest: projectedOnly,
    totalEstimatedInterest:
      Math.round((actualAccrued + projectedOnly) * 100) / 100,
    nominalAnnualRatePercent: nominalAnnual,
    effectiveAnnualizedRatePercent: effectiveAnnual,
    activeRbiRatePercent: resolved.ratePercent,
    rateEffectiveFrom: resolved.effectiveFrom,
    rateSourceUrl: resolved.sourceUrl,
    isOverride: resolved.isOverride,
    daysOverdue: actualDays,
  };
}

interface KnapsackItem {
  index: number;
  id: string;
  amount: number;
  taxImpact: number;
  deadline: string;
}

function isBetterSubset(
  candTax: number,
  candIndices: number[],
  bestTax: number,
  bestIndices: number[],
  items: KnapsackItem[]
): boolean {
  const taxDiff = candTax - bestTax;
  if (Math.abs(taxDiff) > 0.01) {
    return taxDiff > 0;
  }

  // Tie-break 1: earliest statutory deadlines
  const candDeadlines = candIndices
    .map((i) => items[i].deadline)
    .sort();
  const bestDeadlines = bestIndices
    .map((i) => items[i].deadline)
    .sort();
  const minLen = Math.min(candDeadlines.length, bestDeadlines.length);
  for (let i = 0; i < minLen; i++) {
    if (candDeadlines[i] !== bestDeadlines[i]) {
      return candDeadlines[i] < bestDeadlines[i];
    }
  }

  // Tie-break 2: smaller individual invoice amounts / total cash used
  const candSpend = candIndices.reduce((s, i) => s + items[i].amount, 0);
  const bestSpend = bestIndices.reduce((s, i) => s + items[i].amount, 0);
  if (Math.abs(candSpend - bestSpend) > 0.01) {
    return candSpend < bestSpend;
  }
  return candIndices.length > bestIndices.length;
}

/**
 * Exact 0/1 Knapsack solver (branch-and-bound for N <= 25, scaled DP fallback for N > 25).
 * Never splits an invoice across partial payments.
 */
export function solveZeroOneKnapsack(
  candidates: Array<{ id: string; amount: number; taxImpact: number; deadline: string }>,
  budget: number
): Set<string> {
  if (budget <= 0 || candidates.length === 0) return new Set();

  const items: KnapsackItem[] = [...candidates]
    .filter((c) => c.amount > 0 && c.amount <= budget)
    .sort((a, b) => {
      if (a.deadline !== b.deadline) return a.deadline.localeCompare(b.deadline);
      if (a.amount !== b.amount) return a.amount - b.amount;
      return a.id.localeCompare(b.id);
    })
    .map((c, idx) => ({ ...c, index: idx }));

  if (items.length === 0) return new Set();

  if (items.length <= 25) {
    const n = items.length;
    const suffixTax = new Array<number>(n + 1).fill(0);
    for (let i = n - 1; i >= 0; i--) {
      suffixTax[i] = suffixTax[i + 1] + items[i].taxImpact;
    }

    let bestTax = -1;
    let bestIndices: number[] = [];
    const current: number[] = [];
    let visited = 0;
    const MAX_NODES = 1500000;

    const dfs = (idx: number, remBudget: number, curTax: number) => {
      visited++;
      if (visited > MAX_NODES) return;

      if (curTax + suffixTax[idx] < bestTax - 0.01) {
        return;
      }

      if (idx === n) {
        if (
          bestTax < 0 ||
          isBetterSubset(curTax, current, bestTax, bestIndices, items)
        ) {
          bestTax = curTax;
          bestIndices = [...current];
        }
        return;
      }

      const item = items[idx];
      if (item.amount <= remBudget + 1e-6) {
        current.push(idx);
        dfs(idx + 1, remBudget - item.amount, curTax + item.taxImpact);
        current.pop();
      }
      dfs(idx + 1, remBudget, curTax);
    };

    dfs(0, budget, 0);
    return new Set(bestIndices.map((i) => items[i].id));
  }

  // Scaled 0/1 DP fallback for large sets (N > 25)
  const unit = Math.max(100, Math.ceil(budget / 5000));
  const cap = Math.floor(budget / unit);
  const dp = new Float64Array(cap + 1);
  const keep: Uint8Array[] = items.map(() => new Uint8Array(cap + 1));

  for (let i = 0; i < items.length; i++) {
    const w = Math.ceil(items[i].amount / unit);
    const v = items[i].taxImpact;
    if (w > cap) continue;
    for (let c = cap; c >= w; c--) {
      if (dp[c - w] + v > dp[c]) {
        dp[c] = dp[c - w] + v;
        keep[i][c] = 1;
      }
    }
  }

  const chosen = new Set<string>();
  let rem = cap;
  for (let i = items.length - 1; i >= 0; i--) {
    const w = Math.ceil(items[i].amount / unit);
    if (w <= rem && keep[i][rem] === 1) {
      chosen.add(items[i].id);
      rem -= w;
    }
  }
  return chosen;
}

export interface ArbitrageSummary {
  allocations: Record<string, InvoiceAllocation>;
  fyEndDate: string;
  taxRegime: TaxRegime;
  totalPayables: number;
  cashAllocated: number;
  cashRemaining: number;
  estimatedTaxImpactProtected: number;
  unfundedTaxExposure: number;
  workingCapitalPreserved: number;
  actualAccruedInterestTotal: number;
  projectedInterestTotal: number;
  totalEstimatedInterestExposure: number;
  activeRbiRatePercent: number;
  nominalSec16RatePercent: number;
  effectiveSec16RatePercent: number;
  rateEffectiveFrom: string | null;
  rateSourceUrl: string | null;
  isRbiOverride: boolean;
}

export function runLiquidityArbitrage(params: {
  invoices: Invoice[];
  availableCashBudget: number;
  taxSlabRate: number;
  taxRegime: TaxRegime;
  rbiRates: RbiBankRate[];
  rbiOverrideRate: number | null;
  asOfDate?: string;
}): ArbitrageSummary {
  const asOfDate = params.asOfDate ?? DEFAULT_DEMO_AS_OF_DATE;
  const fyEndDate = getFyEndDate(asOfDate);
  const taxFactor = Math.max(0, params.taxSlabRate) / 100;
  const regimeProvision =
    params.taxRegime === "ITA_1961_43BH" ? "Sec. 43B(h)" : "Sec. 37(2)(g)";

  const preFyEligible: Array<{
    id: string;
    amount: number;
    taxImpact: number;
    deadline: string;
  }> = [];

  for (const inv of params.invoices) {
    if (
      inv.status === "Pending" &&
      inv.vendor?.is_43bh_eligible === true &&
      inv.final_statutory_payment_deadline &&
      inv.final_statutory_payment_deadline <= fyEndDate
    ) {
      preFyEligible.push({
        id: inv.id,
        amount: Number(inv.amount),
        taxImpact: Math.round(Number(inv.amount) * taxFactor * 100) / 100,
        deadline: inv.final_statutory_payment_deadline,
      });
    }
  }

  const fundedIds = solveZeroOneKnapsack(
    preFyEligible,
    Math.max(0, params.availableCashBudget)
  );

  const allocations: Record<string, InvoiceAllocation> = {};
  let totalPayables = 0;
  let cashAllocated = 0;
  let estimatedTaxImpactProtected = 0;
  let unfundedTaxExposure = 0;
  let workingCapitalPreserved = 0;
  let actualAccruedInterestTotal = 0;
  let projectedInterestTotal = 0;

  for (const inv of params.invoices) {
    const amount = Number(inv.amount);
    if (inv.status !== "Paid") {
      totalPayables += amount;
    }

    const interest = computeSection16Interest({
      invoice: inv,
      rbiRates: params.rbiRates,
      rbiOverrideRate: params.rbiOverrideRate,
      asOfDate,
    });
    actualAccruedInterestTotal += interest.actualAccruedInterest;
    projectedInterestTotal += interest.projectedInterest;

    const taxImpact = Math.round(amount * taxFactor * 100) / 100;
    let category: AllocationCategory;
    let reason: string;
    let funded = false;

    if (inv.status === "Paid") {
      category = "Paid";
      reason = `Settled on ${inv.paid_date ?? "recorded date"}. Deduction preserved in year of actual payment.`;
    } else if (inv.status === "Disputed") {
      category = "Disputed";
      reason =
        "Timely Sec. 2(b) written defect objection pending supplier removal; statutory clock paused.";
      workingCapitalPreserved += amount;
    } else {
      const eligibility = inv.vendor?.supplier_eligibility_status;
      if (eligibility === "Not_Eligible") {
        category = "Exempt";
        reason =
          inv.vendor?.eligibility_reason ??
          `Exempt from ${regimeProvision}; settle per commercial terms to preserve FY-end cash.`;
        workingCapitalPreserved += amount;
      } else if (
        eligibility === "Pending_Verification" ||
        eligibility === "Historical_Status_Review" ||
        !inv.vendor?.is_43bh_eligible
      ) {
        category = "Pending Verification";
        reason =
          inv.vendor?.eligibility_reason ??
          "Udyam verification or historical status check required before allocating scarce cash.";
        workingCapitalPreserved += amount;
      } else if (
        inv.final_statutory_payment_deadline &&
        inv.final_statutory_payment_deadline > fyEndDate
      ) {
        category = "Safe to Defer";
        reason = `Statutory deadline ${inv.final_statutory_payment_deadline} falls after ${fyEndDate}; paying on time in April/May preserves ${regimeProvision} deduction.`;
        workingCapitalPreserved += amount;
      } else if (fundedIds.has(inv.id)) {
        category = "Pay Now";
        reason = `Selected by 0/1 Knapsack: protects ${regimeProvision} deduction before ${inv.final_statutory_payment_deadline} (${fyEndDate} cutoff).`;
        funded = true;
        cashAllocated += amount;
        estimatedTaxImpactProtected += taxImpact;
      } else {
        category = "Unfunded Risk";
        reason = `Insufficient cash budget before ${fyEndDate}; unpaid past ${inv.final_statutory_payment_deadline} defers deduction under ${regimeProvision}.`;
        unfundedTaxExposure += taxImpact;
      }
    }

    allocations[inv.id] = {
      invoiceId: inv.id,
      category,
      reason,
      estimatedTaxImpact:
        category === "Exempt" ||
        category === "Paid" ||
        category === "Safe to Defer" ||
        category === "Pending Verification" ||
        category === "Disputed"
          ? 0
          : taxImpact,
      interest,
      funded,
    };
  }

  const activeRate = resolveRbiBankRate(
    params.rbiRates,
    asOfDate,
    params.rbiOverrideRate
  );
  const nominalRate = Number((activeRate.ratePercent * 3).toFixed(4));
  const effectiveRate = Number(
    ((Math.pow(1 + nominalRate / 100 / 12, 12) - 1) * 100).toFixed(4)
  );

  return {
    allocations,
    fyEndDate,
    taxRegime: params.taxRegime,
    totalPayables: Math.round(totalPayables * 100) / 100,
    cashAllocated: Math.round(cashAllocated * 100) / 100,
    cashRemaining: Math.max(
      0,
      Math.round((params.availableCashBudget - cashAllocated) * 100) / 100
    ),
    estimatedTaxImpactProtected:
      Math.round(estimatedTaxImpactProtected * 100) / 100,
    unfundedTaxExposure: Math.round(unfundedTaxExposure * 100) / 100,
    workingCapitalPreserved: Math.round(workingCapitalPreserved * 100) / 100,
    actualAccruedInterestTotal:
      Math.round(actualAccruedInterestTotal * 100) / 100,
    projectedInterestTotal: Math.round(projectedInterestTotal * 100) / 100,
    totalEstimatedInterestExposure:
      Math.round((actualAccruedInterestTotal + projectedInterestTotal) * 100) /
      100,
    activeRbiRatePercent: activeRate.ratePercent,
    nominalSec16RatePercent: nominalRate,
    effectiveSec16RatePercent: effectiveRate,
    rateEffectiveFrom: activeRate.effectiveFrom,
    rateSourceUrl: activeRate.sourceUrl,
    isRbiOverride: activeRate.isOverride,
  };
}
