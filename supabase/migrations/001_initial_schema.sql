-- Phase 2: Initial Schema, Historical RBI Bank Rates, Composite Integrity,
-- Deterministic Sec. 2(b) / Sec. 15 Legal State Machine Triggers, and Demo Seed.

CREATE TABLE IF NOT EXISTS public.rbi_bank_rates (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  rate_percent numeric(5,3) NOT NULL CHECK (rate_percent > 0),
  effective_from date NOT NULL UNIQUE,
  effective_to date,
  source_url text NOT NULL,
  verified_at timestamptz NOT NULL DEFAULT now(),
  verification_status text NOT NULL CHECK (
    verification_status IN ('VERIFIED', 'UNVERIFIED', 'REQUIRES_LEGAL_REVIEW')
  ),
  CHECK (effective_to IS NULL OR effective_to >= effective_from)
);

CREATE TABLE IF NOT EXISTS public.companies (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  owner_id uuid REFERENCES auth.users(id) ON DELETE CASCADE,
  is_sandbox boolean NOT NULL DEFAULT false,
  name text NOT NULL,
  tax_regime text NOT NULL DEFAULT 'ITA_2025_37_2_G' CHECK (
    tax_regime IN ('ITA_1961_43BH', 'ITA_2025_37_2_G')
  ),
  tax_slab_rate numeric(5,3) NOT NULL DEFAULT 25.168 CHECK (
    tax_slab_rate >= 0 AND tax_slab_rate <= 100
  ),
  available_cash_budget numeric(14,2) NOT NULL DEFAULT 1300000 CHECK (
    available_cash_budget >= 0
  ),
  rbi_bank_rate_override numeric(5,3) CHECK (
    rbi_bank_rate_override IS NULL OR rbi_bank_rate_override > 0
  ),
  created_at timestamptz NOT NULL DEFAULT now()
);

CREATE TABLE IF NOT EXISTS public.vendors (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  company_id uuid NOT NULL REFERENCES public.companies(id) ON DELETE CASCADE,
  name text NOT NULL,
  udyam_number text,
  udyam_format_valid boolean NOT NULL DEFAULT false,
  udyam_registration_date date,
  enterprise_tier text NOT NULL DEFAULT 'Unknown' CHECK (
    enterprise_tier IN ('Micro', 'Small', 'Medium', 'Unregistered', 'Unknown')
  ),
  activity_type text NOT NULL DEFAULT 'Unknown' CHECK (
    activity_type IN ('Manufacturing', 'Service', 'Trader', 'Mixed_Unverified', 'Unknown')
  ),
  supplier_eligibility_status text NOT NULL DEFAULT 'Pending_Verification' CHECK (
    supplier_eligibility_status IN (
      'Eligible',
      'Not_Eligible',
      'Pending_Verification',
      'Historical_Status_Review'
    )
  ),
  eligibility_reason text,
  eligibility_source text,
  eligibility_verified_at timestamptz,
  is_43bh_eligible boolean NOT NULL DEFAULT false,
  created_at timestamptz NOT NULL DEFAULT now(),
  UNIQUE (company_id, id)
);

CREATE TABLE IF NOT EXISTS public.invoices (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  company_id uuid NOT NULL REFERENCES public.companies(id) ON DELETE CASCADE,
  vendor_id uuid NOT NULL,
  invoice_number text NOT NULL,
  amount numeric(14,2) NOT NULL CHECK (amount > 0),
  delivery_date date NOT NULL,
  written_objection_date date,
  objection_resolution_date date,
  deemed_acceptance_date date,
  acceptance_date date,
  statutory_appointed_day date,
  has_written_agreement boolean NOT NULL DEFAULT false,
  agreed_credit_days integer NOT NULL DEFAULT 0 CHECK (agreed_credit_days >= 0),
  final_statutory_payment_deadline date,
  interest_commencement_date date,
  rule_applied_note text,
  status text NOT NULL DEFAULT 'Pending' CHECK (
    status IN ('Pending', 'Disputed', 'Paid')
  ),
  paid_date date,
  alert_15d_sent boolean NOT NULL DEFAULT false,
  alert_15d_claimed_at timestamptz,
  alert_5d_sent boolean NOT NULL DEFAULT false,
  alert_5d_claimed_at timestamptz,
  created_at timestamptz NOT NULL DEFAULT now(),
  UNIQUE (company_id, id),
  FOREIGN KEY (company_id, vendor_id)
    REFERENCES public.vendors(company_id, id) ON DELETE CASCADE,
  CHECK (paid_date IS NULL OR status = 'Paid'),
  CHECK (
    objection_resolution_date IS NULL
    OR (written_objection_date IS NOT NULL AND objection_resolution_date >= written_objection_date)
  )
);

CREATE TABLE IF NOT EXISTS public.defect_objections (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  company_id uuid NOT NULL REFERENCES public.companies(id) ON DELETE CASCADE,
  invoice_id uuid NOT NULL,
  objection_date date NOT NULL,
  reason text NOT NULL,
  resolved_date date,
  created_at timestamptz NOT NULL DEFAULT now(),
  FOREIGN KEY (company_id, invoice_id)
    REFERENCES public.invoices(company_id, id) ON DELETE CASCADE,
  CHECK (resolved_date IS NULL OR resolved_date >= objection_date)
);

-- Indexes
CREATE INDEX IF NOT EXISTS idx_companies_owner_sandbox
  ON public.companies (owner_id, is_sandbox);

CREATE INDEX IF NOT EXISTS idx_vendors_company
  ON public.vendors (company_id);

CREATE INDEX IF NOT EXISTS idx_invoices_company_status
  ON public.invoices (company_id, status);

CREATE INDEX IF NOT EXISTS idx_invoices_company_deadline
  ON public.invoices (company_id, final_statutory_payment_deadline);

CREATE INDEX IF NOT EXISTS idx_invoices_company_vendor
  ON public.invoices (company_id, vendor_id);

CREATE INDEX IF NOT EXISTS idx_defect_objections_company_invoice
  ON public.defect_objections (company_id, invoice_id);

-- Trigger 1: Deterministic Vendor Udyam & 43B(h)/37(2)(g) Eligibility Sync
CREATE OR REPLACE FUNCTION public.sync_vendor_eligibility()
RETURNS trigger
LANGUAGE plpgsql
SET search_path = ''
AS $$
BEGIN
  IF NEW.udyam_number IS NOT NULL THEN
    NEW.udyam_number := NULLIF(UPPER(BTRIM(NEW.udyam_number)), '');
  END IF;

  NEW.udyam_format_valid := (
    NEW.udyam_number IS NOT NULL
    AND NEW.udyam_number ~ '^UDYAM-[A-Z]{2}-[0-9]{2}-[0-9]{7}$'
  );

  IF NEW.activity_type = 'Trader' THEN
    NEW.supplier_eligibility_status := 'Not_Eligible';
    NEW.eligibility_reason := COALESCE(
      NULLIF(BTRIM(NEW.eligibility_reason), ''),
      'Exempt: Retail/wholesale traders (NIC 45/46/47) are excluded from Sec. 15-18 & Sec. 43B(h)/37(2)(g) under DC MSME OMs.'
    );
  ELSIF NEW.enterprise_tier = 'Medium' THEN
    NEW.supplier_eligibility_status := 'Not_Eligible';
    NEW.eligibility_reason := COALESCE(
      NULLIF(BTRIM(NEW.eligibility_reason), ''),
      'Exempt: Medium enterprises are outside Sec. 43B(h) / Sec. 37(2)(g) scope (Micro & Small only).'
    );
  ELSIF NEW.enterprise_tier = 'Unregistered' THEN
    NEW.supplier_eligibility_status := 'Not_Eligible';
    NEW.eligibility_reason := COALESCE(
      NULLIF(BTRIM(NEW.eligibility_reason), ''),
      'Exempt: Supplier is unregistered on Udyam.'
    );
  ELSIF NEW.supplier_eligibility_status = 'Historical_Status_Review' THEN
    NEW.eligibility_reason := COALESCE(
      NULLIF(BTRIM(NEW.eligibility_reason), ''),
      'Requires legal review: Udyam registration date relative to contract/supply date (Silpi/Mahakali/NBCC).'
    );
  ELSIF NOT NEW.udyam_format_valid THEN
    NEW.supplier_eligibility_status := 'Pending_Verification';
    NEW.eligibility_reason := COALESCE(
      NULLIF(BTRIM(NEW.eligibility_reason), ''),
      'Pending verification: Missing or malformed Udyam number (UDYAM-XX-00-0000000).'
    );
  ELSIF NEW.enterprise_tier NOT IN ('Micro', 'Small')
     OR NEW.activity_type NOT IN ('Manufacturing', 'Service') THEN
    NEW.supplier_eligibility_status := 'Pending_Verification';
    NEW.eligibility_reason := COALESCE(
      NULLIF(BTRIM(NEW.eligibility_reason), ''),
      'Pending verification: Enterprise tier or activity classification requires confirmation.'
    );
  ELSIF NEW.eligibility_verified_at IS NULL THEN
    NEW.supplier_eligibility_status := 'Pending_Verification';
    NEW.eligibility_reason := COALESCE(
      NULLIF(BTRIM(NEW.eligibility_reason), ''),
      'Udyam format is valid, but portal/certificate verification has not been confirmed yet.'
    );
  ELSE
    NEW.supplier_eligibility_status := 'Eligible';
    NEW.eligibility_reason := COALESCE(
      NULLIF(BTRIM(NEW.eligibility_reason), ''),
      'Verified Micro/Small Manufacturing or Service supplier under Sec. 15 & Sec. 43B(h)/37(2)(g).'
    );
  END IF;

  NEW.is_43bh_eligible := (NEW.supplier_eligibility_status = 'Eligible');
  RETURN NEW;
END;
$$;

CREATE OR REPLACE TRIGGER trg_sync_vendor_eligibility
BEFORE INSERT OR UPDATE ON public.vendors
FOR EACH ROW
EXECUTE FUNCTION public.sync_vendor_eligibility();

-- Trigger 2: Deterministic Sec. 2(b) & Sec. 15 Statutory Deadline Calculator
CREATE OR REPLACE FUNCTION public.calculate_msme_statutory_deadline()
RETURNS trigger
LANGUAGE plpgsql
SET search_path = ''
AS $$
BEGIN
  IF NEW.written_objection_date IS NOT NULL THEN
    IF NEW.written_objection_date < NEW.delivery_date
       OR NEW.written_objection_date > (NEW.delivery_date + 15) THEN
      RAISE EXCEPTION
        'Sec. 2(b) Violation: Written defect objection (%) must occur within 15 days of delivery_date (% to %).',
        NEW.written_objection_date, NEW.delivery_date, (NEW.delivery_date + 15);
    END IF;

    IF NEW.objection_resolution_date IS NULL THEN
      IF NEW.status <> 'Paid' THEN
        NEW.status := 'Disputed';
      END IF;
      NEW.deemed_acceptance_date := NULL;
      NEW.acceptance_date := NULL;
      NEW.statutory_appointed_day := NULL;
      NEW.final_statutory_payment_deadline := NULL;
      NEW.interest_commencement_date := NULL;
      NEW.rule_applied_note := 'Clock Paused (Sec. 2(b)): Timely written defect objection pending supplier removal';
      RETURN NEW;
    ELSE
      IF NEW.objection_resolution_date < NEW.written_objection_date THEN
        RAISE EXCEPTION
          'Invalid resolution date (%) before written_objection_date (%).',
          NEW.objection_resolution_date, NEW.written_objection_date;
      END IF;
      NEW.deemed_acceptance_date := NULL;
      NEW.acceptance_date := NEW.objection_resolution_date;
      IF NEW.status = 'Disputed' THEN
        NEW.status := 'Pending';
      END IF;
    END IF;
  ELSIF NEW.status = 'Disputed' THEN
    NEW.deemed_acceptance_date := NULL;
    NEW.acceptance_date := NULL;
    NEW.statutory_appointed_day := NULL;
    NEW.final_statutory_payment_deadline := NULL;
    NEW.interest_commencement_date := NULL;
    NEW.rule_applied_note := 'Clock Paused (Sec. 2(b)): Disputed awaiting defect resolution';
    RETURN NEW;
  ELSE
    NEW.deemed_acceptance_date := NEW.delivery_date;
    NEW.acceptance_date := NEW.delivery_date;
  END IF;

  NEW.statutory_appointed_day := NEW.acceptance_date + 16;

  IF NOT NEW.has_written_agreement THEN
    NEW.final_statutory_payment_deadline := NEW.acceptance_date + 15;
    NEW.interest_commencement_date := NEW.final_statutory_payment_deadline + 1;
    NEW.rule_applied_note := 'Sec. 15 Unwritten Order Cap (15d before Appointed Day)';
  ELSIF NEW.agreed_credit_days > 45 THEN
    NEW.final_statutory_payment_deadline := NEW.acceptance_date + 45;
    NEW.interest_commencement_date := NEW.final_statutory_payment_deadline + 1;
    NEW.rule_applied_note := 'Sec. 15 Override: Net-' || NEW.agreed_credit_days || ' capped to 45d';
  ELSE
    NEW.final_statutory_payment_deadline := NEW.acceptance_date + NEW.agreed_credit_days;
    NEW.interest_commencement_date := NEW.final_statutory_payment_deadline + 1;
    NEW.rule_applied_note := 'Contractual Credit (' || NEW.agreed_credit_days || 'd)';
  END IF;

  RETURN NEW;
END;
$$;

CREATE OR REPLACE TRIGGER trg_calculate_msme_statutory_deadline
BEFORE INSERT OR UPDATE ON public.invoices
FOR EACH ROW
EXECUTE FUNCTION public.calculate_msme_statutory_deadline();

-- Trigger 3: Defect Objection Window Guard & Invoice Synchronization
CREATE OR REPLACE FUNCTION public.validate_defect_objection()
RETURNS trigger
LANGUAGE plpgsql
SET search_path = ''
AS $$
DECLARE
  v_delivery_date date;
BEGIN
  SELECT delivery_date
  INTO v_delivery_date
  FROM public.invoices
  WHERE id = NEW.invoice_id
    AND company_id = NEW.company_id;

  IF v_delivery_date IS NULL THEN
    RAISE EXCEPTION 'Invoice % not found for company %.', NEW.invoice_id, NEW.company_id;
  END IF;

  IF NEW.objection_date < v_delivery_date OR NEW.objection_date > (v_delivery_date + 15) THEN
    RAISE EXCEPTION
      'Sec. 2(b) Violation: Defect objection on % is outside the 15-day statutory window from delivery_date (% to %).',
      NEW.objection_date, v_delivery_date, (v_delivery_date + 15);
  END IF;

  RETURN NEW;
END;
$$;

CREATE OR REPLACE TRIGGER trg_validate_defect_objection
BEFORE INSERT OR UPDATE ON public.defect_objections
FOR EACH ROW
EXECUTE FUNCTION public.validate_defect_objection();

CREATE OR REPLACE FUNCTION public.handle_defect_objection()
RETURNS trigger
LANGUAGE plpgsql
SET search_path = ''
AS $$
BEGIN
  IF NEW.resolved_date IS NULL THEN
    UPDATE public.invoices
    SET
      written_objection_date = NEW.objection_date,
      objection_resolution_date = NULL,
      status = CASE WHEN status = 'Paid' THEN 'Paid' ELSE 'Disputed' END
    WHERE id = NEW.invoice_id
      AND company_id = NEW.company_id;
  ELSE
    UPDATE public.invoices
    SET
      written_objection_date = NEW.objection_date,
      objection_resolution_date = NEW.resolved_date,
      status = CASE WHEN status = 'Paid' THEN 'Paid' ELSE 'Pending' END
    WHERE id = NEW.invoice_id
      AND company_id = NEW.company_id;
  END IF;

  RETURN NEW;
END;
$$;

CREATE OR REPLACE TRIGGER trg_handle_defect_objection
AFTER INSERT OR UPDATE ON public.defect_objections
FOR EACH ROW
EXECUTE FUNCTION public.handle_defect_objection();

-- Seed Verified Historical RBI Bank Rates (2023-2026)
INSERT INTO public.rbi_bank_rates (
  rate_percent, effective_from, effective_to, source_url, verification_status
) VALUES
  (6.750, '2023-02-08', '2025-02-06', 'https://www.rbi.org.in', 'VERIFIED'),
  (6.500, '2025-02-07', '2025-04-08', 'https://www.rbi.org.in', 'VERIFIED'),
  (6.250, '2025-04-09', '2025-06-05', 'https://www.rbi.org.in', 'VERIFIED'),
  (5.750, '2025-06-06', '2025-12-04', 'https://www.rbi.org.in', 'VERIFIED'),
  (5.500, '2025-12-05', '2026-10-06', 'https://www.rbi.org.in', 'VERIFIED'),
  (5.750, '2026-10-07', '2026-12-03', 'https://www.rbi.org.in', 'VERIFIED'),
  (6.250, '2026-12-04', NULL, 'https://www.rbi.org.in', 'VERIFIED')
ON CONFLICT (effective_from) DO UPDATE SET
  rate_percent = EXCLUDED.rate_percent,
  effective_to = EXCLUDED.effective_to,
  source_url = EXCLUDED.source_url,
  verification_status = EXCLUDED.verification_status;

-- Seed Public Read-Only Demo Company (Synthetic Data, FY 2026-27 anchored at 2027-03-23)
INSERT INTO public.companies (
  id, owner_id, is_sandbox, name, tax_regime, tax_slab_rate, available_cash_budget
) VALUES (
  '00000000-0000-0000-0000-000000000001',
  NULL,
  false,
  'Sahyadri Auto Components Pvt. Ltd. (Demo)',
  'ITA_2025_37_2_G',
  25.168,
  1300000.00
)
ON CONFLICT (id) DO NOTHING;

INSERT INTO public.vendors (
  id, company_id, name, udyam_number, udyam_registration_date,
  enterprise_tier, activity_type, supplier_eligibility_status,
  eligibility_source, eligibility_verified_at
) VALUES
  (
    '10000000-0000-0000-0000-000000000001',
    '00000000-0000-0000-0000-000000000001',
    'Apex Precision Tools',
    'UDYAM-MH-26-0048291',
    '2021-04-12',
    'Micro',
    'Manufacturing',
    'Eligible',
    'Synthetic Demo Seed (Udyam Verified)',
    '2027-02-01T00:00:00Z'
  ),
  (
    '10000000-0000-0000-0000-000000000002',
    '00000000-0000-0000-0000-000000000001',
    'Kaveri Industrial Packaging',
    'UDYAM-MH-26-0091420',
    '2022-08-19',
    'Small',
    'Service',
    'Eligible',
    'Synthetic Demo Seed (Udyam Verified)',
    '2027-02-01T00:00:00Z'
  ),
  (
    '10000000-0000-0000-0000-000000000003',
    '00000000-0000-0000-0000-000000000001',
    'Vega CNC Works',
    'UDYAM-MH-26-0077312',
    '2020-11-05',
    'Micro',
    'Manufacturing',
    'Eligible',
    'Synthetic Demo Seed (Udyam Verified)',
    '2027-02-01T00:00:00Z'
  ),
  (
    '10000000-0000-0000-0000-000000000004',
    '00000000-0000-0000-0000-000000000001',
    'Shree Castings Pvt Ltd',
    'UDYAM-MH-26-0031105',
    '2021-07-22',
    'Micro',
    'Manufacturing',
    'Eligible',
    'Synthetic Demo Seed (Udyam Verified)',
    '2027-02-01T00:00:00Z'
  ),
  (
    '10000000-0000-0000-0000-000000000005',
    '00000000-0000-0000-0000-000000000001',
    'Bharat Heavy Fasteners Ltd',
    'UDYAM-MH-26-0011904',
    '2020-09-14',
    'Medium',
    'Manufacturing',
    'Not_Eligible',
    'Synthetic Demo Seed (Udyam Verified Medium)',
    '2027-02-01T00:00:00Z'
  )
ON CONFLICT (id) DO NOTHING;

INSERT INTO public.invoices (
  id, company_id, vendor_id, invoice_number, amount,
  delivery_date, has_written_agreement, agreed_credit_days, status
) VALUES
  (
    '20000000-0000-0000-0000-000000000001',
    '00000000-0000-0000-0000-000000000001',
    '10000000-0000-0000-0000-000000000001',
    'APX-2027-0118',
    1200000.00,
    '2027-02-10',
    true,
    45,
    'Pending'
  ),
  (
    '20000000-0000-0000-0000-000000000002',
    '00000000-0000-0000-0000-000000000001',
    '10000000-0000-0000-0000-000000000002',
    'KAV-2027-0402',
    650000.00,
    '2027-02-13',
    true,
    90,
    'Pending'
  ),
  (
    '20000000-0000-0000-0000-000000000003',
    '00000000-0000-0000-0000-000000000001',
    '10000000-0000-0000-0000-000000000003',
    'VEG-2027-0881',
    520000.00,
    '2027-03-18',
    true,
    45,
    'Pending'
  ),
  (
    '20000000-0000-0000-0000-000000000004',
    '00000000-0000-0000-0000-000000000001',
    '10000000-0000-0000-0000-000000000004',
    'SHR-2027-0309',
    480000.00,
    '2027-03-03',
    true,
    45,
    'Pending'
  ),
  (
    '20000000-0000-0000-0000-000000000005',
    '00000000-0000-0000-0000-000000000001',
    '10000000-0000-0000-0000-000000000005',
    'BHF-2027-0915',
    900000.00,
    '2027-02-15',
    true,
    45,
    'Pending'
  )
ON CONFLICT (id) DO NOTHING;

INSERT INTO public.defect_objections (
  id, company_id, invoice_id, objection_date, reason, resolved_date
) VALUES (
  '30000000-0000-0000-0000-000000000001',
  '00000000-0000-0000-0000-000000000001',
  '20000000-0000-0000-0000-000000000004',
  '2027-03-11',
  'Dimensional tolerance deviation (>0.08mm) on 40 casting housings; awaiting supplier rework batch.',
  NULL
)
ON CONFLICT (id) DO NOTHING;
