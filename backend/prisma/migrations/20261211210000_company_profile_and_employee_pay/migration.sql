ALTER TABLE "companies" ADD COLUMN "ubigeo" VARCHAR(6),
ADD COLUMN "location_department" VARCHAR(80),
ADD COLUMN "location_province" VARCHAR(80),
ADD COLUMN "location_district" VARCHAR(80),
ADD COLUMN "taxpayer_status" VARCHAR(80),
ADD COLUMN "taxpayer_condition" VARCHAR(80),
ADD COLUMN "billing_environment" VARCHAR(20) NOT NULL DEFAULT 'SANDBOX',
ADD COLUMN "logo_path" TEXT,
ADD COLUMN "logo_file_name" VARCHAR(255),
ADD COLUMN "logo_mime_type" VARCHAR(100),
ADD COLUMN "logo_size_bytes" BIGINT,
ADD COLUMN "logo_updated_at" TIMESTAMPTZ(6);

ALTER TABLE "companies" ADD CONSTRAINT "companies_billing_environment_check" CHECK ("billing_environment" IN ('SANDBOX', 'PRODUCTION'));
ALTER TABLE "companies" ADD CONSTRAINT "companies_logo_size_check" CHECK ("logo_size_bytes" IS NULL OR "logo_size_bytes" > 0);

ALTER TABLE "employees" ADD COLUMN "work_start_time" TIME(0),
ADD COLUMN "work_end_time" TIME(0),
ADD COLUMN "night_shift" BOOLEAN NOT NULL DEFAULT false,
ADD COLUMN "salary_amount" DECIMAL(12,2),
ADD COLUMN "salary_currency" VARCHAR(3);

ALTER TABLE "employees" ADD CONSTRAINT "employees_salary_currency_check" CHECK ("salary_currency" IS NULL OR "salary_currency" IN ('PEN', 'USD'));
ALTER TABLE "employees" ADD CONSTRAINT "employees_salary_pair_check" CHECK (("salary_amount" IS NULL AND "salary_currency" IS NULL) OR ("salary_amount" IS NOT NULL AND "salary_currency" IS NOT NULL AND "salary_amount" > 0));
ALTER TABLE "employees" ADD CONSTRAINT "employees_schedule_pair_check" CHECK (("work_start_time" IS NULL AND "work_end_time" IS NULL) OR ("work_start_time" IS NOT NULL AND "work_end_time" IS NOT NULL));

CREATE TABLE "company_tax_credentials" (
    "company_id" UUID NOT NULL,
    "sol_user_cipher" TEXT,
    "sol_secret_cipher" TEXT,
    "sol_user_hint" VARCHAR(8),
    "certificate_path" TEXT,
    "certificate_file_name" VARCHAR(255),
    "certificate_password_cipher" TEXT,
    "certificate_status" VARCHAR(20) NOT NULL DEFAULT 'NONE',
    "updated_by_user_id" UUID,
    "updated_at" TIMESTAMPTZ(6) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    CONSTRAINT "company_tax_credentials_pkey" PRIMARY KEY ("company_id")
);

ALTER TABLE "company_tax_credentials" ADD CONSTRAINT "company_tax_credentials_company_id_fkey" FOREIGN KEY ("company_id") REFERENCES "companies"("id") ON DELETE CASCADE ON UPDATE RESTRICT;
ALTER TABLE "company_tax_credentials" ADD CONSTRAINT "company_tax_credentials_updated_by_user_id_fkey" FOREIGN KEY ("updated_by_user_id") REFERENCES "users"("id") ON DELETE RESTRICT ON UPDATE RESTRICT;
ALTER TABLE "company_tax_credentials" ADD CONSTRAINT "company_tax_credentials_status_check" CHECK ("certificate_status" IN ('NONE', 'CONFIGURED', 'ERROR'));
