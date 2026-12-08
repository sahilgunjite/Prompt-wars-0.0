export type TaxRegime = "ITA_1961_43BH" | "ITA_2025_37_2_G";

export type EnterpriseTier =
  | "Micro"
  | "Small"
  | "Medium"
  | "Unregistered"
  | "Unknown";

export type ActivityType =
  | "Manufacturing"
  | "Service"
  | "Trader"
  | "Mixed_Unverified"
  | "Unknown";

export type SupplierEligibilityStatus =
  | "Eligible"
  | "Not_Eligible"
  | "Pending_Verification"
  | "Historical_Status_Review";

export type InvoiceStatus = "Pending" | "Disputed" | "Paid";

export type VerificationStatus = "VERIFIED" | "UNVERIFIED" | "REQUIRES_LEGAL_REVIEW";

export interface RbiBankRate {
  id: string;
  rate_percent: number;
  effective_from: string;
  effective_to: string | null;
  source_url: string;
  verified_at: string;
  verification_status: VerificationStatus;
}

export interface Company {
  id: string;
  owner_id: string | null;
  is_sandbox: boolean;
  name: string;
  tax_regime: TaxRegime;
  tax_slab_rate: number;
  available_cash_budget: number;
  rbi_bank_rate_override: number | null;
  created_at: string;
}

export interface Vendor {
  id: string;
  company_id: string;
  name: string;
  udyam_number: string | null;
  udyam_format_valid: boolean;
  udyam_registration_date: string | null;
  enterprise_tier: EnterpriseTier;
  activity_type: ActivityType;
  supplier_eligibility_status: SupplierEligibilityStatus;
  eligibility_reason: string | null;
  eligibility_source: string | null;
  eligibility_verified_at: string | null;
  is_43bh_eligible: boolean;
  created_at: string;
}

export interface DefectObjection {
  id: string;
  company_id: string;
  invoice_id: string;
  objection_date: string;
  reason: string;
  resolved_date: string | null;
  created_at: string;
}

export interface Invoice {
  id: string;
  company_id: string;
  vendor_id: string;
  invoice_number: string;
  amount: number;
  delivery_date: string;
  written_objection_date: string | null;
  objection_resolution_date: string | null;
  deemed_acceptance_date: string | null;
  acceptance_date: string | null;
  statutory_appointed_day: string | null;
  has_written_agreement: boolean;
  agreed_credit_days: number;
  final_statutory_payment_deadline: string | null;
  interest_commencement_date: string | null;
  rule_applied_note: string | null;
  status: InvoiceStatus;
  paid_date: string | null;
  alert_15d_sent: boolean;
  alert_15d_claimed_at: string | null;
  alert_5d_sent: boolean;
  alert_5d_claimed_at: string | null;
  created_at: string;
  vendor?: Vendor;
  defect_objections?: DefectObjection[];
}

export interface ExtractedInvoiceData {
  vendor_name: string | null;
  udyam_number: string | null;
  udyam_format_valid: boolean;
  udyam_registration_date: string | null;
  enterprise_tier: EnterpriseTier;
  activity_type: ActivityType;
  invoice_number: string | null;
  amount: number | null;
  delivery_date: string | null;
  has_written_agreement: boolean;
  agreed_credit_days: number;
  detected_defect_dispute: boolean;
  defect_objection_date: string | null;
  defect_reason: string | null;
}

export interface ExtractInvoiceResponse {
  data: ExtractedInvoiceData;
  source: "groq" | "rules_fallback";
  confidence: "high" | "medium" | "low";
  warnings: string[];
}

export type AllocationCategory =
  | "Pay Now"
  | "Unfunded Risk"
  | "Safe to Defer"
  | "Exempt"
  | "Disputed"
  | "Pending Verification"
  | "Paid";

export interface InterestBreakdown {
  actualAccruedInterest: number;
  projectedInterest: number;
  totalEstimatedInterest: number;
  nominalAnnualRatePercent: number;
  effectiveAnnualizedRatePercent: number;
  activeRbiRatePercent: number;
  rateEffectiveFrom: string | null;
  rateSourceUrl: string | null;
  isOverride: boolean;
  daysOverdue: number;
}

export interface InvoiceAllocation {
  invoiceId: string;
  category: AllocationCategory;
  reason: string;
  estimatedTaxImpact: number;
  interest: InterestBreakdown;
  funded: boolean;
}

export interface VerifiedInvoiceSubmission {
  vendorName: string;
  udyamNumber: string | null;
  udyamRegistrationDate: string | null;
  enterpriseTier: EnterpriseTier;
  activityType: ActivityType;
  udyamVerified: boolean;
  invoiceNumber: string;
  amount: number;
  deliveryDate: string;
  hasWrittenAgreement: boolean;
  agreedCreditDays: number;
  hasDefectObjection: boolean;
  defectObjectionDate: string | null;
  defectReason: string | null;
}
