CREATE TABLE "employee_insurance_profiles" (
  "id" UUID NOT NULL DEFAULT gen_random_uuid(),
  "employee_id" UUID NOT NULL,
  "coverage_type" VARCHAR(20) NOT NULL,
  "provider_name" VARCHAR(160),
  "policy_number" VARCHAR(80),
  CONSTRAINT "employee_insurance_profiles_pkey" PRIMARY KEY ("id"),
  CONSTRAINT "employee_insurance_profiles_employee_id_key" UNIQUE ("employee_id"),
  CONSTRAINT "employee_insurance_profiles_coverage_type_check"
    CHECK ("coverage_type" IN ('ESSALUD', 'SIS', 'EPS', 'PRIVATE', 'SCTR', 'OTHER', 'NONE')),
  CONSTRAINT "employee_insurance_profiles_provider_check"
    CHECK (("coverage_type" <> 'OTHER' OR NULLIF(BTRIM("provider_name"), '') IS NOT NULL)
      AND ("coverage_type" <> 'NONE' OR ("provider_name" IS NULL AND "policy_number" IS NULL)))
);

CREATE TABLE "employee_emergency_contacts" (
  "id" UUID NOT NULL DEFAULT gen_random_uuid(),
  "employee_id" UUID NOT NULL,
  "slot" INTEGER NOT NULL,
  "first_name" VARCHAR(100) NOT NULL,
  "paternal_surname" VARCHAR(80) NOT NULL,
  "maternal_surname" VARCHAR(80),
  "relationship" VARCHAR(20) NOT NULL,
  "phone" VARCHAR(30) NOT NULL,
  "address" TEXT,
  CONSTRAINT "employee_emergency_contacts_pkey" PRIMARY KEY ("id"),
  CONSTRAINT "employee_emergency_contacts_employee_slot_key" UNIQUE ("employee_id", "slot"),
  CONSTRAINT "employee_emergency_contacts_slot_check" CHECK ("slot" IN (1, 2)),
  CONSTRAINT "employee_emergency_contacts_relationship_check"
    CHECK ("relationship" IN ('FATHER', 'MOTHER', 'SPOUSE', 'SIBLING', 'CHILD', 'RELATIVE', 'FRIEND', 'OTHER')),
  CONSTRAINT "employee_emergency_contacts_phone_check"
    CHECK (length(regexp_replace("phone", '[^0-9]', '', 'g')) BETWEEN 7 AND 15)
);

CREATE TABLE "employee_bank_accounts" (
  "id" UUID NOT NULL DEFAULT gen_random_uuid(),
  "employee_id" UUID NOT NULL,
  "bank_name" VARCHAR(120) NOT NULL,
  "other_bank_name" VARCHAR(160),
  "account_type" VARCHAR(20) NOT NULL,
  "account_number" VARCHAR(40) NOT NULL,
  "currency" VARCHAR(3) NOT NULL,
  "cci" VARCHAR(20),
  CONSTRAINT "employee_bank_accounts_pkey" PRIMARY KEY ("id"),
  CONSTRAINT "employee_bank_accounts_employee_id_key" UNIQUE ("employee_id"),
  CONSTRAINT "employee_bank_accounts_type_check" CHECK ("account_type" IN ('SAVINGS', 'CHECKING')),
  CONSTRAINT "employee_bank_accounts_currency_check" CHECK ("currency" IN ('PEN', 'USD')),
  CONSTRAINT "employee_bank_accounts_number_check" CHECK ("account_number" ~ '^[0-9]{1,40}$'),
  CONSTRAINT "employee_bank_accounts_cci_check" CHECK ("cci" IS NULL OR "cci" ~ '^[0-9]{20}$'),
  CONSTRAINT "employee_bank_accounts_other_name_check"
    CHECK (("bank_name" = 'OTHER' AND NULLIF(BTRIM("other_bank_name"), '') IS NOT NULL)
      OR ("bank_name" <> 'OTHER' AND "other_bank_name" IS NULL))
);

ALTER TABLE "employee_insurance_profiles"
  ADD CONSTRAINT "employee_insurance_profiles_employee_id_fkey"
  FOREIGN KEY ("employee_id") REFERENCES "employees"("id") ON DELETE CASCADE ON UPDATE RESTRICT;

ALTER TABLE "employee_emergency_contacts"
  ADD CONSTRAINT "employee_emergency_contacts_employee_id_fkey"
  FOREIGN KEY ("employee_id") REFERENCES "employees"("id") ON DELETE CASCADE ON UPDATE RESTRICT;

ALTER TABLE "employee_bank_accounts"
  ADD CONSTRAINT "employee_bank_accounts_employee_id_fkey"
  FOREIGN KEY ("employee_id") REFERENCES "employees"("id") ON DELETE CASCADE ON UPDATE RESTRICT;

INSERT INTO permissions (id, module_id, code, name, action)
SELECT gen_random_uuid(), m.id, 'employees.sensitive.view', 'Consultar datos privados de personal', 'view'
FROM modules m
WHERE m.code = 'operations'
  AND NOT EXISTS (SELECT 1 FROM permissions p WHERE p.code = 'employees.sensitive.view');

INSERT INTO permissions (id, module_id, code, name, action)
SELECT gen_random_uuid(), m.id, 'employees.sensitive.manage', 'Modificar datos privados de personal', 'manage'
FROM modules m
WHERE m.code = 'operations'
  AND NOT EXISTS (SELECT 1 FROM permissions p WHERE p.code = 'employees.sensitive.manage');

INSERT INTO role_permissions (role_id, permission_id, is_granted)
SELECT r.id, p.id, true
FROM roles r
JOIN permissions p ON p.code = 'employees.sensitive.view'
WHERE r.code = 'general_administrator'
  AND NOT EXISTS (
    SELECT 1 FROM role_permissions rp
    WHERE rp.role_id = r.id AND rp.permission_id = p.id
  );

INSERT INTO role_permissions (role_id, permission_id, is_granted)
SELECT r.id, p.id, true
FROM roles r
JOIN permissions p ON p.code = 'employees.sensitive.manage'
WHERE r.code = 'general_administrator'
  AND NOT EXISTS (
    SELECT 1 FROM role_permissions rp
    WHERE rp.role_id = r.id AND rp.permission_id = p.id
  );
