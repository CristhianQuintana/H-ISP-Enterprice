-- Dirección secundaria, adjuntos de personal y control de pagos.

ALTER TABLE "employees" ADD COLUMN "address_secondary" TEXT;

CREATE TABLE "employee_files" (
    "id" UUID NOT NULL DEFAULT gen_random_uuid(),
    "employee_id" UUID NOT NULL,
    "original_name" VARCHAR(255) NOT NULL,
    "stored_name" VARCHAR(255) NOT NULL,
    "mime_type" VARCHAR(120) NOT NULL,
    "size_bytes" INTEGER NOT NULL,
    "storage_path" TEXT NOT NULL,
    "uploaded_by_user_id" UUID NOT NULL,
    "created_at" TIMESTAMPTZ(6) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "deleted_at" TIMESTAMPTZ(6),

    CONSTRAINT "employee_files_pkey" PRIMARY KEY ("id")
);

CREATE INDEX "employee_files_employee_id_deleted_at_idx" ON "employee_files"("employee_id", "deleted_at");

ALTER TABLE "employee_files" ADD CONSTRAINT "employee_files_employee_id_fkey" FOREIGN KEY ("employee_id") REFERENCES "employees"("id") ON DELETE RESTRICT ON UPDATE RESTRICT;
ALTER TABLE "employee_files" ADD CONSTRAINT "employee_files_uploaded_by_user_id_fkey" FOREIGN KEY ("uploaded_by_user_id") REFERENCES "users"("id") ON DELETE RESTRICT ON UPDATE RESTRICT;

CREATE TABLE "payroll_settlements" (
    "id" UUID NOT NULL DEFAULT gen_random_uuid(),
    "company_id" UUID NOT NULL,
    "employee_id" UUID NOT NULL,
    "code" VARCHAR(40) NOT NULL,
    "period_year" INTEGER NOT NULL,
    "period_month" INTEGER NOT NULL,
    "period_type" VARCHAR(20) NOT NULL,
    "period_half" VARCHAR(20),
    "period_start" DATE NOT NULL,
    "period_end" DATE NOT NULL,
    "admission_date_snapshot" DATE,
    "payment_date" DATE,
    "paid_on" DATE,
    "currency" VARCHAR(3) NOT NULL,
    "work_schedule_snapshot" TEXT,
    "daily_rate" DECIMAL(12,2),
    "hourly_rate" DECIMAL(12,2),
    "total_earnings" DECIMAL(12,2) NOT NULL,
    "total_deductions" DECIMAL(12,2) NOT NULL,
    "net_amount" DECIMAL(12,2) NOT NULL,
    "status" VARCHAR(20) NOT NULL DEFAULT 'DRAFT',
    "observations" TEXT,
    "complementary" BOOLEAN NOT NULL DEFAULT false,
    "justification" TEXT,
    "employee_name_snapshot" VARCHAR(260) NOT NULL,
    "document_type_snapshot" VARCHAR(20) NOT NULL,
    "document_number_snapshot" VARCHAR(30) NOT NULL,
    "company_name_snapshot" VARCHAR(200) NOT NULL,
    "job_title_snapshot" VARCHAR(120) NOT NULL,
    "area_name_snapshot" VARCHAR(120),
    "created_by_user_id" UUID NOT NULL,
    "updated_by_user_id" UUID,
    "paid_by_user_id" UUID,
    "paid_at" TIMESTAMPTZ(6),
    "paid_note" TEXT,
    "voided_at" TIMESTAMPTZ(6),
    "created_at" TIMESTAMPTZ(6) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updated_at" TIMESTAMPTZ(6) NOT NULL,

    CONSTRAINT "payroll_settlements_pkey" PRIMARY KEY ("id")
);

CREATE UNIQUE INDEX "payroll_settlements_company_id_code_key" ON "payroll_settlements"("company_id", "code");
CREATE INDEX "payroll_settlements_company_id_period_year_period_month_status_idx" ON "payroll_settlements"("company_id", "period_year", "period_month", "status");
CREATE INDEX "payroll_settlements_employee_id_period_year_period_month_idx" ON "payroll_settlements"("employee_id", "period_year", "period_month");
CREATE INDEX "payroll_settlements_company_id_payment_date_idx" ON "payroll_settlements"("company_id", "payment_date");

ALTER TABLE "payroll_settlements" ADD CONSTRAINT "payroll_settlements_company_id_fkey" FOREIGN KEY ("company_id") REFERENCES "companies"("id") ON DELETE RESTRICT ON UPDATE RESTRICT;
ALTER TABLE "payroll_settlements" ADD CONSTRAINT "payroll_settlements_employee_id_fkey" FOREIGN KEY ("employee_id") REFERENCES "employees"("id") ON DELETE RESTRICT ON UPDATE RESTRICT;
ALTER TABLE "payroll_settlements" ADD CONSTRAINT "payroll_settlements_created_by_user_id_fkey" FOREIGN KEY ("created_by_user_id") REFERENCES "users"("id") ON DELETE RESTRICT ON UPDATE RESTRICT;
ALTER TABLE "payroll_settlements" ADD CONSTRAINT "payroll_settlements_updated_by_user_id_fkey" FOREIGN KEY ("updated_by_user_id") REFERENCES "users"("id") ON DELETE RESTRICT ON UPDATE RESTRICT;
ALTER TABLE "payroll_settlements" ADD CONSTRAINT "payroll_settlements_paid_by_user_id_fkey" FOREIGN KEY ("paid_by_user_id") REFERENCES "users"("id") ON DELETE RESTRICT ON UPDATE RESTRICT;

CREATE TABLE "payroll_concepts" (
    "id" UUID NOT NULL DEFAULT gen_random_uuid(),
    "settlement_id" UUID NOT NULL,
    "concept_type" VARCHAR(20) NOT NULL,
    "description" VARCHAR(200) NOT NULL,
    "quantity" DECIMAL(12,2),
    "unit" VARCHAR(40),
    "unit_amount" DECIMAL(12,2),
    "line_amount" DECIMAL(12,2) NOT NULL,
    "sort_order" INTEGER NOT NULL,
    "created_at" TIMESTAMPTZ(6) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "payroll_concepts_pkey" PRIMARY KEY ("id")
);

CREATE INDEX "payroll_concepts_settlement_id_concept_type_sort_order_idx" ON "payroll_concepts"("settlement_id", "concept_type", "sort_order");
ALTER TABLE "payroll_concepts" ADD CONSTRAINT "payroll_concepts_settlement_id_fkey" FOREIGN KEY ("settlement_id") REFERENCES "payroll_settlements"("id") ON DELETE CASCADE ON UPDATE RESTRICT;

CREATE TABLE "cash_box_requests" (
    "id" UUID NOT NULL DEFAULT gen_random_uuid(),
    "company_id" UUID NOT NULL,
    "request_number" VARCHAR(40) NOT NULL,
    "administrative_unit" VARCHAR(200) NOT NULL,
    "fund_responsible" VARCHAR(200) NOT NULL,
    "request_date" DATE NOT NULL,
    "period_label" VARCHAR(80) NOT NULL,
    "request_description" VARCHAR(300) NOT NULL,
    "status" VARCHAR(20) NOT NULL DEFAULT 'ISSUED',
    "total_amount" DECIMAL(12,2) NOT NULL,
    "created_by_user_id" UUID NOT NULL,
    "created_at" TIMESTAMPTZ(6) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "cash_box_requests_pkey" PRIMARY KEY ("id")
);

CREATE UNIQUE INDEX "cash_box_requests_company_id_request_number_key" ON "cash_box_requests"("company_id", "request_number");
CREATE INDEX "cash_box_requests_company_id_request_date_idx" ON "cash_box_requests"("company_id", "request_date");
ALTER TABLE "cash_box_requests" ADD CONSTRAINT "cash_box_requests_company_id_fkey" FOREIGN KEY ("company_id") REFERENCES "companies"("id") ON DELETE RESTRICT ON UPDATE RESTRICT;
ALTER TABLE "cash_box_requests" ADD CONSTRAINT "cash_box_requests_created_by_user_id_fkey" FOREIGN KEY ("created_by_user_id") REFERENCES "users"("id") ON DELETE RESTRICT ON UPDATE RESTRICT;

CREATE TABLE "cash_box_request_items" (
    "id" UUID NOT NULL DEFAULT gen_random_uuid(),
    "cash_box_request_id" UUID NOT NULL,
    "settlement_id" UUID,
    "expense_type" VARCHAR(120) NOT NULL,
    "period_label" VARCHAR(80) NOT NULL,
    "detail" VARCHAR(300) NOT NULL,
    "document_number" VARCHAR(40),
    "amount" DECIMAL(12,2) NOT NULL,
    "sort_order" INTEGER NOT NULL,

    CONSTRAINT "cash_box_request_items_pkey" PRIMARY KEY ("id")
);

CREATE INDEX "cash_box_request_items_cash_box_request_id_sort_order_idx" ON "cash_box_request_items"("cash_box_request_id", "sort_order");
ALTER TABLE "cash_box_request_items" ADD CONSTRAINT "cash_box_request_items_cash_box_request_id_fkey" FOREIGN KEY ("cash_box_request_id") REFERENCES "cash_box_requests"("id") ON DELETE CASCADE ON UPDATE RESTRICT;
ALTER TABLE "cash_box_request_items" ADD CONSTRAINT "cash_box_request_items_settlement_id_fkey" FOREIGN KEY ("settlement_id") REFERENCES "payroll_settlements"("id") ON DELETE RESTRICT ON UPDATE RESTRICT;
