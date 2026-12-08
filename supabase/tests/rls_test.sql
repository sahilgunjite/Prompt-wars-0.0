-- Phase 3: pgTAP Security & Legal Integrity Test Suite (7 Assertions)
CREATE EXTENSION IF NOT EXISTS pgtap WITH SCHEMA extensions;

BEGIN;

SET LOCAL search_path = public, extensions;

SELECT plan(8);

-- Prepare synthetic test users in auth.users
INSERT INTO auth.users (
  instance_id, id, aud, role, email, encrypted_password,
  email_confirmed_at, raw_app_meta_data, raw_user_meta_data,
  created_at, updated_at, is_anonymous
) VALUES
  (
    '00000000-0000-0000-0000-000000000000',
    'aaaaaaaa-aaaa-aaaa-aaaa-aaaaaaaaaaaa',
    'authenticated',
    'authenticated',
    'user_a@example.test',
    'not-used',
    now(),
    '{}'::jsonb,
    '{}'::jsonb,
    now(),
    now(),
    true
  ),
  (
    '00000000-0000-0000-0000-000000000000',
    'bbbbbbbb-bbbb-bbbb-bbbb-bbbbbbbbbbbb',
    'authenticated',
    'authenticated',
    'user_b@example.test',
    'not-used',
    now(),
    '{}'::jsonb,
    '{}'::jsonb,
    now(),
    now(),
    true
  )
ON CONFLICT (id) DO NOTHING;

-- Seed User A non-sandbox company (to verify reset_judge_sandbox preserves it)
INSERT INTO public.companies (id, owner_id, is_sandbox, name)
VALUES (
  'cccccccc-cccc-cccc-cccc-cccccccccccc',
  'aaaaaaaa-aaaa-aaaa-aaaa-aaaaaaaaaaaa',
  false,
  'User A Production Company'
)
ON CONFLICT (id) DO NOTHING;

-- Seed User A sandbox via RPC as User A
SET LOCAL ROLE authenticated;
SELECT set_config('request.jwt.claim.sub', 'aaaaaaaa-aaaa-aaaa-aaaa-aaaaaaaaaaaa', true);
SELECT set_config('request.jwt.claims', '{"sub":"aaaaaaaa-aaaa-aaaa-aaaa-aaaaaaaaaaaa","role":"authenticated"}', true);
SELECT public.seed_judge_sandbox();

-- Assertion 1: anon cannot insert into invoices
RESET ROLE;
SET LOCAL ROLE anon;
SELECT set_config('request.jwt.claims', '{"role":"anon"}', true);
SELECT throws_ok(
  $$
    INSERT INTO public.invoices (
      company_id, vendor_id, invoice_number, amount, delivery_date
    ) VALUES (
      '00000000-0000-0000-0000-000000000001',
      '10000000-0000-0000-0000-000000000001',
      'ANON-FAIL-001',
      10000,
      '2027-03-01'
    )
  $$,
  '42501',
  NULL,
  '1. anon cannot insert into invoices'
);

-- Assertion 2: User A can read/write own sandbox company invoices
RESET ROLE;
SET LOCAL ROLE authenticated;
SELECT set_config('request.jwt.claim.sub', 'aaaaaaaa-aaaa-aaaa-aaaa-aaaaaaaaaaaa', true);
SELECT set_config('request.jwt.claims', '{"sub":"aaaaaaaa-aaaa-aaaa-aaaa-aaaaaaaaaaaa","role":"authenticated"}', true);
SELECT is(
  (
    SELECT count(*)::int
    FROM public.invoices i
    JOIN public.companies c ON c.id = i.company_id
    WHERE c.owner_id = 'aaaaaaaa-aaaa-aaaa-aaaa-aaaaaaaaaaaa'
      AND c.is_sandbox = true
  ),
  5,
  '2. User A can read own 5 seeded sandbox invoices'
);

-- Assertion 3: User B gets 0 rows querying User A company
RESET ROLE;
SET LOCAL ROLE authenticated;
SELECT set_config('request.jwt.claim.sub', 'bbbbbbbb-bbbb-bbbb-bbbb-bbbbbbbbbbbb', true);
SELECT set_config('request.jwt.claims', '{"sub":"bbbbbbbb-bbbb-bbbb-bbbb-bbbbbbbbbbbb","role":"authenticated"}', true);
SELECT is(
  (
    SELECT count(*)::int
    FROM public.companies
    WHERE owner_id = 'aaaaaaaa-aaaa-aaaa-aaaa-aaaaaaaaaaaa'
  ),
  0,
  '3. User B gets 0 rows querying User A company'
);

-- Assertion 4: Cross-company (company_id, vendor_id) composite FK insert is rejected
RESET ROLE;
SET LOCAL ROLE authenticated;
SELECT set_config('request.jwt.claim.sub', 'aaaaaaaa-aaaa-aaaa-aaaa-aaaaaaaaaaaa', true);
SELECT set_config('request.jwt.claims', '{"sub":"aaaaaaaa-aaaa-aaaa-aaaa-aaaaaaaaaaaa","role":"authenticated"}', true);
SELECT throws_ok(
  $$
    INSERT INTO public.invoices (
      company_id, vendor_id, invoice_number, amount, delivery_date
    ) VALUES (
      'cccccccc-cccc-cccc-cccc-cccccccccccc',
      '10000000-0000-0000-0000-000000000001',
      'CROSS-TENANT-FK-FAIL',
      50000,
      '2027-03-01'
    )
  $$,
  '23503',
  NULL,
  '4. Cross-company (company_id, vendor_id) FK insert is rejected'
);

-- Assertion 5: reset_judge_sandbox() deletes only User A is_sandbox = true and preserves is_sandbox = false
SELECT public.reset_judge_sandbox();
SELECT is(
  (
    SELECT count(*)::int
    FROM public.companies
    WHERE id = 'cccccccc-cccc-cccc-cccc-cccccccccccc'
      AND is_sandbox = false
  ),
  1,
  '5. reset_judge_sandbox() preserves non-sandbox company while resetting sandbox'
);

-- Assertion 6: Net-90 written agreement caps final_statutory_payment_deadline at acceptance_date + 45
SELECT is(
  (
    SELECT (i.final_statutory_payment_deadline - i.acceptance_date)::int
    FROM public.invoices i
    JOIN public.companies c ON c.id = i.company_id
    WHERE c.owner_id = 'aaaaaaaa-aaaa-aaaa-aaaa-aaaaaaaaaaaa'
      AND c.is_sandbox = true
      AND i.invoice_number = 'KAV-2027-0402'
  ),
  45,
  '6. Net-90 written agreement caps final_statutory_payment_deadline at acceptance_date + 45'
);

-- Assertion 7: Defect objection on delivery_date + 16 is rejected, and resolving valid objection recalculates deadline
SELECT throws_ok(
  $$
    INSERT INTO public.defect_objections (
      company_id, invoice_id, objection_date, reason
    )
    SELECT
      i.company_id,
      i.id,
      i.delivery_date + 16,
      'Late objection outside Sec. 2(b) 15-day window'
    FROM public.invoices i
    JOIN public.companies c ON c.id = i.company_id
    WHERE c.owner_id = 'aaaaaaaa-aaaa-aaaa-aaaa-aaaaaaaaaaaa'
      AND c.is_sandbox = true
      AND i.invoice_number = 'APX-2027-0118'
  $$,
  'P0001',
  NULL,
  '7a. Defect objection on delivery_date + 16 is rejected'
);

UPDATE public.defect_objections d
SET resolved_date = '2027-03-23'
FROM public.companies c
WHERE d.company_id = c.id
  AND c.owner_id = 'aaaaaaaa-aaaa-aaaa-aaaa-aaaaaaaaaaaa'
  AND c.is_sandbox = true;

-- Assertion 7b: Resolving valid objection recalculates acceptance_date and final_statutory_payment_deadline
SELECT is(
  (
    SELECT i.final_statutory_payment_deadline::text
    FROM public.invoices i
    JOIN public.companies c ON c.id = i.company_id
    WHERE c.owner_id = 'aaaaaaaa-aaaa-aaaa-aaaa-aaaaaaaaaaaa'
      AND c.is_sandbox = true
      AND i.invoice_number = 'SHR-2027-0309'
  ),
  '2027-05-07',
  '7b. Resolving valid objection recalculates acceptance_date and final_statutory_payment_deadline'
);

SELECT * FROM finish();
ROLLBACK;
