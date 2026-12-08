-- Phase 3: Strict Row Level Security (RLS), Composite Ownership Policies,
-- and Hardened Judge Sandbox RPCs.

-- 1. Enable RLS on all public tables
ALTER TABLE public.rbi_bank_rates ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.companies ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.vendors ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.invoices ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.defect_objections ENABLE ROW LEVEL SECURITY;

-- 2. Enforce least-privilege table grants
REVOKE ALL ON public.rbi_bank_rates FROM PUBLIC, anon, authenticated;
REVOKE ALL ON public.companies FROM PUBLIC, anon, authenticated;
REVOKE ALL ON public.vendors FROM PUBLIC, anon, authenticated;
REVOKE ALL ON public.invoices FROM PUBLIC, anon, authenticated;
REVOKE ALL ON public.defect_objections FROM PUBLIC, anon, authenticated;

GRANT SELECT ON public.rbi_bank_rates TO anon, authenticated;
GRANT SELECT ON public.companies, public.vendors, public.invoices, public.defect_objections TO anon;
GRANT SELECT, INSERT, UPDATE, DELETE ON public.companies, public.vendors, public.invoices, public.defect_objections TO authenticated;

-- 3. RLS Policies: rbi_bank_rates (public read-only reference data)
CREATE POLICY "rbi_bank_rates_select_public"
  ON public.rbi_bank_rates
  FOR SELECT
  TO anon, authenticated
  USING (true);

-- 4. RLS Policies: companies
CREATE POLICY "companies_select_anon_demo"
  ON public.companies
  FOR SELECT
  TO anon
  USING (id = '00000000-0000-0000-0000-000000000001'::uuid);

CREATE POLICY "companies_select_authenticated"
  ON public.companies
  FOR SELECT
  TO authenticated
  USING (
    id = '00000000-0000-0000-0000-000000000001'::uuid
    OR (owner_id IS NOT NULL AND owner_id = (SELECT auth.uid()))
  );

CREATE POLICY "companies_insert_authenticated"
  ON public.companies
  FOR INSERT
  TO authenticated
  WITH CHECK (owner_id IS NOT NULL AND owner_id = (SELECT auth.uid()));

CREATE POLICY "companies_update_authenticated"
  ON public.companies
  FOR UPDATE
  TO authenticated
  USING (owner_id IS NOT NULL AND owner_id = (SELECT auth.uid()))
  WITH CHECK (owner_id IS NOT NULL AND owner_id = (SELECT auth.uid()));

CREATE POLICY "companies_delete_authenticated"
  ON public.companies
  FOR DELETE
  TO authenticated
  USING (owner_id IS NOT NULL AND owner_id = (SELECT auth.uid()));

-- 5. RLS Policies: vendors
CREATE POLICY "vendors_select_anon_demo"
  ON public.vendors
  FOR SELECT
  TO anon
  USING (company_id = '00000000-0000-0000-0000-000000000001'::uuid);

CREATE POLICY "vendors_select_authenticated"
  ON public.vendors
  FOR SELECT
  TO authenticated
  USING (
    company_id = '00000000-0000-0000-0000-000000000001'::uuid
    OR EXISTS (
      SELECT 1
      FROM public.companies c
      WHERE c.id = vendors.company_id
        AND c.owner_id IS NOT NULL
        AND c.owner_id = (SELECT auth.uid())
    )
  );

CREATE POLICY "vendors_insert_authenticated"
  ON public.vendors
  FOR INSERT
  TO authenticated
  WITH CHECK (
    EXISTS (
      SELECT 1
      FROM public.companies c
      WHERE c.id = vendors.company_id
        AND c.owner_id IS NOT NULL
        AND c.owner_id = (SELECT auth.uid())
    )
  );

CREATE POLICY "vendors_update_authenticated"
  ON public.vendors
  FOR UPDATE
  TO authenticated
  USING (
    EXISTS (
      SELECT 1
      FROM public.companies c
      WHERE c.id = vendors.company_id
        AND c.owner_id IS NOT NULL
        AND c.owner_id = (SELECT auth.uid())
    )
  )
  WITH CHECK (
    EXISTS (
      SELECT 1
      FROM public.companies c
      WHERE c.id = vendors.company_id
        AND c.owner_id IS NOT NULL
        AND c.owner_id = (SELECT auth.uid())
    )
  );

CREATE POLICY "vendors_delete_authenticated"
  ON public.vendors
  FOR DELETE
  TO authenticated
  USING (
    EXISTS (
      SELECT 1
      FROM public.companies c
      WHERE c.id = vendors.company_id
        AND c.owner_id IS NOT NULL
        AND c.owner_id = (SELECT auth.uid())
    )
  );

-- 6. RLS Policies: invoices
CREATE POLICY "invoices_select_anon_demo"
  ON public.invoices
  FOR SELECT
  TO anon
  USING (company_id = '00000000-0000-0000-0000-000000000001'::uuid);

CREATE POLICY "invoices_select_authenticated"
  ON public.invoices
  FOR SELECT
  TO authenticated
  USING (
    company_id = '00000000-0000-0000-0000-000000000001'::uuid
    OR EXISTS (
      SELECT 1
      FROM public.companies c
      WHERE c.id = invoices.company_id
        AND c.owner_id IS NOT NULL
        AND c.owner_id = (SELECT auth.uid())
    )
  );

CREATE POLICY "invoices_insert_authenticated"
  ON public.invoices
  FOR INSERT
  TO authenticated
  WITH CHECK (
    EXISTS (
      SELECT 1
      FROM public.companies c
      WHERE c.id = invoices.company_id
        AND c.owner_id IS NOT NULL
        AND c.owner_id = (SELECT auth.uid())
    )
  );

CREATE POLICY "invoices_update_authenticated"
  ON public.invoices
  FOR UPDATE
  TO authenticated
  USING (
    EXISTS (
      SELECT 1
      FROM public.companies c
      WHERE c.id = invoices.company_id
        AND c.owner_id IS NOT NULL
        AND c.owner_id = (SELECT auth.uid())
    )
  )
  WITH CHECK (
    EXISTS (
      SELECT 1
      FROM public.companies c
      WHERE c.id = invoices.company_id
        AND c.owner_id IS NOT NULL
        AND c.owner_id = (SELECT auth.uid())
    )
  );

CREATE POLICY "invoices_delete_authenticated"
  ON public.invoices
  FOR DELETE
  TO authenticated
  USING (
    EXISTS (
      SELECT 1
      FROM public.companies c
      WHERE c.id = invoices.company_id
        AND c.owner_id IS NOT NULL
        AND c.owner_id = (SELECT auth.uid())
    )
  );

-- 7. RLS Policies: defect_objections
CREATE POLICY "defect_objections_select_anon_demo"
  ON public.defect_objections
  FOR SELECT
  TO anon
  USING (company_id = '00000000-0000-0000-0000-000000000001'::uuid);

CREATE POLICY "defect_objections_select_authenticated"
  ON public.defect_objections
  FOR SELECT
  TO authenticated
  USING (
    company_id = '00000000-0000-0000-0000-000000000001'::uuid
    OR EXISTS (
      SELECT 1
      FROM public.companies c
      WHERE c.id = defect_objections.company_id
        AND c.owner_id IS NOT NULL
        AND c.owner_id = (SELECT auth.uid())
    )
  );

CREATE POLICY "defect_objections_insert_authenticated"
  ON public.defect_objections
  FOR INSERT
  TO authenticated
  WITH CHECK (
    EXISTS (
      SELECT 1
      FROM public.companies c
      WHERE c.id = defect_objections.company_id
        AND c.owner_id IS NOT NULL
        AND c.owner_id = (SELECT auth.uid())
    )
  );

CREATE POLICY "defect_objections_update_authenticated"
  ON public.defect_objections
  FOR UPDATE
  TO authenticated
  USING (
    EXISTS (
      SELECT 1
      FROM public.companies c
      WHERE c.id = defect_objections.company_id
        AND c.owner_id IS NOT NULL
        AND c.owner_id = (SELECT auth.uid())
    )
  )
  WITH CHECK (
    EXISTS (
      SELECT 1
      FROM public.companies c
      WHERE c.id = defect_objections.company_id
        AND c.owner_id IS NOT NULL
        AND c.owner_id = (SELECT auth.uid())
    )
  );

CREATE POLICY "defect_objections_delete_authenticated"
  ON public.defect_objections
  FOR DELETE
  TO authenticated
  USING (
    EXISTS (
      SELECT 1
      FROM public.companies c
      WHERE c.id = defect_objections.company_id
        AND c.owner_id IS NOT NULL
        AND c.owner_id = (SELECT auth.uid())
    )
  );

-- 8. Hardened Judge Sandbox RPCs (SECURITY DEFINER, explicit auth.uid() guard, is_sandbox isolation)
CREATE UNIQUE INDEX IF NOT EXISTS uniq_companies_owner_sandbox
  ON public.companies (owner_id)
  WHERE is_sandbox = true AND owner_id IS NOT NULL;

CREATE OR REPLACE FUNCTION public.seed_judge_sandbox()
RETURNS uuid
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = ''
AS $$
DECLARE
  v_uid uuid;
  v_demo_company_id CONSTANT uuid := '00000000-0000-0000-0000-000000000001'::uuid;
  v_sandbox_company_id uuid;
  v_vendor_rec record;
  v_inv_rec record;
  v_obj_rec record;
  v_new_vendor_id uuid;
  v_new_invoice_id uuid;
BEGIN
  v_uid := (SELECT auth.uid());
  IF v_uid IS NULL THEN
    RAISE EXCEPTION 'Authentication required to seed judge sandbox.';
  END IF;

  -- Serialize concurrent sandbox initialization requests per user
  PERFORM pg_advisory_xact_lock(hashtext(v_uid::text));

  SELECT id
  INTO v_sandbox_company_id
  FROM public.companies
  WHERE owner_id = v_uid
    AND is_sandbox = true
  LIMIT 1;

  IF v_sandbox_company_id IS NOT NULL THEN
    RETURN v_sandbox_company_id;
  END IF;

  INSERT INTO public.companies (
    owner_id,
    is_sandbox,
    name,
    tax_regime,
    tax_slab_rate,
    available_cash_budget,
    rbi_bank_rate_override
  )
  SELECT
    v_uid,
    true,
    'Sahyadri Auto Components Pvt. Ltd. (Judge Sandbox)',
    c.tax_regime,
    c.tax_slab_rate,
    c.available_cash_budget,
    c.rbi_bank_rate_override
  FROM public.companies c
  WHERE c.id = v_demo_company_id
  RETURNING id INTO v_sandbox_company_id;

  IF v_sandbox_company_id IS NULL THEN
    INSERT INTO public.companies (
      owner_id,
      is_sandbox,
      name,
      tax_regime,
      tax_slab_rate,
      available_cash_budget
    )
    VALUES (
      v_uid,
      true,
      'Sahyadri Auto Components Pvt. Ltd. (Judge Sandbox)',
      'ITA_2025_37_2_G',
      25.168,
      1300000.00
    )
    RETURNING id INTO v_sandbox_company_id;
  END IF;

  FOR v_vendor_rec IN
    SELECT *
    FROM public.vendors
    WHERE company_id = v_demo_company_id
    ORDER BY created_at, id
  LOOP
    INSERT INTO public.vendors (
      company_id,
      name,
      udyam_number,
      udyam_registration_date,
      enterprise_tier,
      activity_type,
      supplier_eligibility_status,
      eligibility_reason,
      eligibility_source,
      eligibility_verified_at
    )
    VALUES (
      v_sandbox_company_id,
      v_vendor_rec.name,
      v_vendor_rec.udyam_number,
      v_vendor_rec.udyam_registration_date,
      v_vendor_rec.enterprise_tier,
      v_vendor_rec.activity_type,
      v_vendor_rec.supplier_eligibility_status,
      v_vendor_rec.eligibility_reason,
      v_vendor_rec.eligibility_source,
      v_vendor_rec.eligibility_verified_at
    )
    RETURNING id INTO v_new_vendor_id;

    FOR v_inv_rec IN
      SELECT *
      FROM public.invoices
      WHERE company_id = v_demo_company_id
        AND vendor_id = v_vendor_rec.id
      ORDER BY created_at, id
    LOOP
      INSERT INTO public.invoices (
        company_id,
        vendor_id,
        invoice_number,
        amount,
        delivery_date,
        has_written_agreement,
        agreed_credit_days,
        status,
        paid_date
      )
      VALUES (
        v_sandbox_company_id,
        v_new_vendor_id,
        v_inv_rec.invoice_number,
        v_inv_rec.amount,
        v_inv_rec.delivery_date,
        v_inv_rec.has_written_agreement,
        v_inv_rec.agreed_credit_days,
        CASE WHEN v_inv_rec.status = 'Paid' THEN 'Paid' ELSE 'Pending' END,
        v_inv_rec.paid_date
      )
      RETURNING id INTO v_new_invoice_id;

      FOR v_obj_rec IN
        SELECT *
        FROM public.defect_objections
        WHERE company_id = v_demo_company_id
          AND invoice_id = v_inv_rec.id
        ORDER BY created_at, id
      LOOP
        INSERT INTO public.defect_objections (
          company_id,
          invoice_id,
          objection_date,
          reason,
          resolved_date
        )
        VALUES (
          v_sandbox_company_id,
          v_new_invoice_id,
          v_obj_rec.objection_date,
          v_obj_rec.reason,
          v_obj_rec.resolved_date
        );
      END LOOP;
    END LOOP;
  END LOOP;

  RETURN v_sandbox_company_id;
END;
$$;

CREATE OR REPLACE FUNCTION public.reset_judge_sandbox()
RETURNS uuid
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = ''
AS $$
DECLARE
  v_uid uuid;
BEGIN
  v_uid := (SELECT auth.uid());
  IF v_uid IS NULL THEN
    RAISE EXCEPTION 'Authentication required to reset judge sandbox.';
  END IF;

  DELETE FROM public.companies
  WHERE owner_id = v_uid
    AND is_sandbox = true;

  RETURN public.seed_judge_sandbox();
END;
$$;

REVOKE ALL ON FUNCTION public.seed_judge_sandbox() FROM PUBLIC, anon;
GRANT EXECUTE ON FUNCTION public.seed_judge_sandbox() TO authenticated;

REVOKE ALL ON FUNCTION public.reset_judge_sandbox() FROM PUBLIC, anon;
GRANT EXECUTE ON FUNCTION public.reset_judge_sandbox() TO authenticated;
