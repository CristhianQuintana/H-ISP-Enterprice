-- AlterTable
ALTER TABLE "customers" ADD COLUMN IF NOT EXISTS "customer_kind" VARCHAR(20) NOT NULL DEFAULT 'STANDARD';

-- AlterTable
ALTER TABLE "customer_services" ADD COLUMN IF NOT EXISTS "plan_id" UUID;

-- CreateIndex
CREATE INDEX IF NOT EXISTS "customers_company_id_customer_kind_idx" ON "customers"("company_id", "customer_kind");

-- CreateTable
CREATE TABLE IF NOT EXISTS "service_types" (
    "id" UUID NOT NULL DEFAULT gen_random_uuid(),
    "company_id" UUID NOT NULL,
    "code" VARCHAR(40) NOT NULL,
    "name" VARCHAR(120) NOT NULL,
    "description" TEXT,
    "is_active" BOOLEAN NOT NULL DEFAULT true,
    "created_at" TIMESTAMPTZ(6) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updated_at" TIMESTAMPTZ(6) NOT NULL,
    CONSTRAINT "service_types_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE IF NOT EXISTS "service_plans" (
    "id" UUID NOT NULL DEFAULT gen_random_uuid(),
    "company_id" UUID NOT NULL,
    "service_type_id" UUID,
    "code" VARCHAR(40) NOT NULL,
    "name" VARCHAR(120) NOT NULL,
    "description" TEXT,
    "capacity" VARCHAR(40),
    "capacity_unit" VARCHAR(20),
    "currency" VARCHAR(3),
    "installation_price" DECIMAL(12,2),
    "rent_price" DECIMAL(12,2),
    "is_active" BOOLEAN NOT NULL DEFAULT true,
    "valid_from" DATE,
    "valid_until" DATE,
    "created_at" TIMESTAMPTZ(6) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updated_at" TIMESTAMPTZ(6) NOT NULL,
    CONSTRAINT "service_plans_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE IF NOT EXISTS "commercial_agreements" (
    "id" UUID NOT NULL DEFAULT gen_random_uuid(),
    "company_id" UUID NOT NULL,
    "customer_id" UUID,
    "code" VARCHAR(40) NOT NULL,
    "name" VARCHAR(160) NOT NULL,
    "agreement_type" VARCHAR(80),
    "description" TEXT,
    "location_label" VARCHAR(200),
    "node_label" VARCHAR(120),
    "status" VARCHAR(40) NOT NULL DEFAULT 'ACTIVE',
    "starts_on" DATE,
    "ends_on" DATE,
    "responsible" VARCHAR(150),
    "conditions" TEXT,
    "created_at" TIMESTAMPTZ(6) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updated_at" TIMESTAMPTZ(6) NOT NULL,
    CONSTRAINT "commercial_agreements_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE IF NOT EXISTS "service_contracts" (
    "id" UUID NOT NULL DEFAULT gen_random_uuid(),
    "company_id" UUID NOT NULL,
    "customer_id" UUID NOT NULL,
    "code" VARCHAR(60) NOT NULL,
    "modality" VARCHAR(40) NOT NULL,
    "status" VARCHAR(40) NOT NULL DEFAULT 'DRAFT',
    "signed_on" DATE,
    "starts_on" DATE,
    "ends_on" DATE,
    "currency" VARCHAR(3),
    "amount" DECIMAL(14,2),
    "payment_terms" TEXT,
    "exchange_rate" DECIMAL(12,6),
    "internal_responsible" VARCHAR(150),
    "presentation_note" TEXT,
    "requirements_note" TEXT,
    "economic_proposal_note" TEXT,
    "installation_business_days" INTEGER,
    "deadline_starts_on" DATE,
    "deadline_target_on" DATE,
    "corporate_flow" VARCHAR(40),
    "observations" TEXT,
    "created_at" TIMESTAMPTZ(6) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updated_at" TIMESTAMPTZ(6) NOT NULL,
    CONSTRAINT "service_contracts_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE IF NOT EXISTS "contract_stage_entries" (
    "id" UUID NOT NULL DEFAULT gen_random_uuid(),
    "contract_id" UUID NOT NULL,
    "name" VARCHAR(120) NOT NULL,
    "stage_type" VARCHAR(80),
    "occurred_on" DATE,
    "responsible" VARCHAR(150),
    "status" VARCHAR(40) NOT NULL DEFAULT 'PENDING',
    "result" TEXT,
    "sort_order" INTEGER NOT NULL DEFAULT 0,
    "created_at" TIMESTAMPTZ(6) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updated_at" TIMESTAMPTZ(6) NOT NULL,
    CONSTRAINT "contract_stage_entries_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE IF NOT EXISTS "contract_modifications" (
    "id" UUID NOT NULL DEFAULT gen_random_uuid(),
    "contract_id" UUID NOT NULL,
    "field" VARCHAR(80) NOT NULL,
    "previous_value" TEXT,
    "next_value" TEXT,
    "effective_on" DATE,
    "reason" TEXT,
    "changed_by_user_id" UUID NOT NULL,
    "created_at" TIMESTAMPTZ(6) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    CONSTRAINT "contract_modifications_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE IF NOT EXISTS "contract_service_links" (
    "id" UUID NOT NULL DEFAULT gen_random_uuid(),
    "contract_id" UUID NOT NULL,
    "service_id" UUID NOT NULL,
    CONSTRAINT "contract_service_links_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE IF NOT EXISTS "work_orders" (
    "id" UUID NOT NULL DEFAULT gen_random_uuid(),
    "company_id" UUID NOT NULL,
    "customer_id" UUID NOT NULL,
    "service_id" UUID,
    "contract_id" UUID,
    "code" VARCHAR(40) NOT NULL,
    "work_type" VARCHAR(40) NOT NULL,
    "address" TEXT,
    "latitude" DECIMAL(9,6),
    "longitude" DECIMAL(9,6),
    "description" TEXT,
    "expected_result" TEXT,
    "priority" VARCHAR(40),
    "scheduled_on" DATE,
    "due_on" DATE,
    "status" VARCHAR(40) NOT NULL DEFAULT 'PLANNED',
    "supervisor_employee_id" UUID,
    "observations" TEXT,
    "created_by_user_id" UUID NOT NULL,
    "created_at" TIMESTAMPTZ(6) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updated_at" TIMESTAMPTZ(6) NOT NULL,
    CONSTRAINT "work_orders_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE IF NOT EXISTS "work_tasks" (
    "id" UUID NOT NULL DEFAULT gen_random_uuid(),
    "company_id" UUID NOT NULL,
    "work_order_id" UUID NOT NULL,
    "title" VARCHAR(160) NOT NULL,
    "description" TEXT,
    "expected_result" TEXT,
    "status" VARCHAR(40) NOT NULL DEFAULT 'ASSIGNED',
    "scheduled_at" TIMESTAMPTZ(6),
    "due_at" TIMESTAMPTZ(6),
    "assigned_by_user_id" UUID,
    "created_at" TIMESTAMPTZ(6) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updated_at" TIMESTAMPTZ(6) NOT NULL,
    CONSTRAINT "work_tasks_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE IF NOT EXISTS "task_assignments" (
    "id" UUID NOT NULL DEFAULT gen_random_uuid(),
    "task_id" UUID NOT NULL,
    "employee_id" UUID NOT NULL,
    "is_primary" BOOLEAN NOT NULL DEFAULT false,
    "assigned_by_user_id" UUID NOT NULL,
    "assigned_at" TIMESTAMPTZ(6) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "unassigned_at" TIMESTAMPTZ(6),
    "reason" TEXT,
    CONSTRAINT "task_assignments_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE IF NOT EXISTS "task_status_history" (
    "id" UUID NOT NULL DEFAULT gen_random_uuid(),
    "task_id" UUID NOT NULL,
    "from_status" VARCHAR(40),
    "to_status" VARCHAR(40) NOT NULL,
    "changed_by_user_id" UUID NOT NULL,
    "source" VARCHAR(20) NOT NULL DEFAULT 'web',
    "observation" TEXT,
    "created_at" TIMESTAMPTZ(6) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    CONSTRAINT "task_status_history_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE IF NOT EXISTS "task_evidences" (
    "id" UUID NOT NULL DEFAULT gen_random_uuid(),
    "task_id" UUID NOT NULL,
    "category" VARCHAR(40) NOT NULL,
    "file_path" TEXT NOT NULL,
    "file_name" VARCHAR(255) NOT NULL,
    "mime_type" VARCHAR(100) NOT NULL,
    "size_bytes" BIGINT NOT NULL,
    "captured_by_user_id" UUID NOT NULL,
    "captured_at" TIMESTAMPTZ(6) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    CONSTRAINT "task_evidences_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE IF NOT EXISTS "conformity_acts" (
    "id" UUID NOT NULL DEFAULT gen_random_uuid(),
    "task_id" UUID NOT NULL,
    "work_type" VARCHAR(40) NOT NULL,
    "observations" TEXT,
    "technician_employee_id" UUID,
    "signed_at" TIMESTAMPTZ(6),
    "created_at" TIMESTAMPTZ(6) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    CONSTRAINT "conformity_acts_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE IF NOT EXISTS "act_signatures" (
    "id" UUID NOT NULL DEFAULT gen_random_uuid(),
    "act_id" UUID NOT NULL,
    "signature_path" TEXT NOT NULL,
    "signed_at" TIMESTAMPTZ(6) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "signer_label" VARCHAR(150),
    CONSTRAINT "act_signatures_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE IF NOT EXISTS "report_exports" (
    "id" UUID NOT NULL DEFAULT gen_random_uuid(),
    "company_id" UUID,
    "report_code" VARCHAR(80) NOT NULL,
    "format" VARCHAR(20) NOT NULL,
    "filters" JSONB NOT NULL,
    "generated_by_user_id" UUID NOT NULL,
    "created_at" TIMESTAMPTZ(6) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    CONSTRAINT "report_exports_pkey" PRIMARY KEY ("id")
);

CREATE UNIQUE INDEX IF NOT EXISTS "service_types_company_id_code_key" ON "service_types"("company_id", "code");
CREATE INDEX IF NOT EXISTS "service_types_company_id_is_active_idx" ON "service_types"("company_id", "is_active");
CREATE UNIQUE INDEX IF NOT EXISTS "service_plans_company_id_code_key" ON "service_plans"("company_id", "code");
CREATE INDEX IF NOT EXISTS "service_plans_company_id_is_active_idx" ON "service_plans"("company_id", "is_active");
CREATE UNIQUE INDEX IF NOT EXISTS "commercial_agreements_company_id_code_key" ON "commercial_agreements"("company_id", "code");
CREATE INDEX IF NOT EXISTS "commercial_agreements_company_id_status_idx" ON "commercial_agreements"("company_id", "status");
CREATE UNIQUE INDEX IF NOT EXISTS "service_contracts_company_id_code_key" ON "service_contracts"("company_id", "code");
CREATE INDEX IF NOT EXISTS "service_contracts_company_id_status_modality_idx" ON "service_contracts"("company_id", "status", "modality");
CREATE INDEX IF NOT EXISTS "service_contracts_customer_id_idx" ON "service_contracts"("customer_id");
CREATE INDEX IF NOT EXISTS "contract_stage_entries_contract_id_sort_order_idx" ON "contract_stage_entries"("contract_id", "sort_order");
CREATE INDEX IF NOT EXISTS "contract_modifications_contract_id_created_at_idx" ON "contract_modifications"("contract_id", "created_at");
CREATE UNIQUE INDEX IF NOT EXISTS "contract_service_links_contract_id_service_id_key" ON "contract_service_links"("contract_id", "service_id");
CREATE UNIQUE INDEX IF NOT EXISTS "work_orders_company_id_code_key" ON "work_orders"("company_id", "code");
CREATE INDEX IF NOT EXISTS "work_orders_company_id_status_work_type_idx" ON "work_orders"("company_id", "status", "work_type");
CREATE INDEX IF NOT EXISTS "work_orders_customer_id_idx" ON "work_orders"("customer_id");
CREATE INDEX IF NOT EXISTS "work_tasks_company_id_status_idx" ON "work_tasks"("company_id", "status");
CREATE INDEX IF NOT EXISTS "work_tasks_work_order_id_idx" ON "work_tasks"("work_order_id");
CREATE INDEX IF NOT EXISTS "task_assignments_task_id_idx" ON "task_assignments"("task_id");
CREATE INDEX IF NOT EXISTS "task_assignments_employee_id_idx" ON "task_assignments"("employee_id");
CREATE INDEX IF NOT EXISTS "task_status_history_task_id_created_at_idx" ON "task_status_history"("task_id", "created_at");
CREATE INDEX IF NOT EXISTS "task_evidences_task_id_category_idx" ON "task_evidences"("task_id", "category");
CREATE INDEX IF NOT EXISTS "conformity_acts_task_id_idx" ON "conformity_acts"("task_id");
CREATE INDEX IF NOT EXISTS "act_signatures_act_id_idx" ON "act_signatures"("act_id");
CREATE INDEX IF NOT EXISTS "report_exports_report_code_created_at_idx" ON "report_exports"("report_code", "created_at");
CREATE INDEX IF NOT EXISTS "customer_services_plan_id_idx" ON "customer_services"("plan_id");

ALTER TABLE "service_types" ADD CONSTRAINT "service_types_company_id_fkey" FOREIGN KEY ("company_id") REFERENCES "companies"("id") ON DELETE RESTRICT ON UPDATE RESTRICT;
ALTER TABLE "service_plans" ADD CONSTRAINT "service_plans_company_id_fkey" FOREIGN KEY ("company_id") REFERENCES "companies"("id") ON DELETE RESTRICT ON UPDATE RESTRICT;
ALTER TABLE "service_plans" ADD CONSTRAINT "service_plans_service_type_id_fkey" FOREIGN KEY ("service_type_id") REFERENCES "service_types"("id") ON DELETE RESTRICT ON UPDATE RESTRICT;
ALTER TABLE "customer_services" ADD CONSTRAINT "customer_services_plan_id_fkey" FOREIGN KEY ("plan_id") REFERENCES "service_plans"("id") ON DELETE RESTRICT ON UPDATE RESTRICT;
ALTER TABLE "commercial_agreements" ADD CONSTRAINT "commercial_agreements_company_id_fkey" FOREIGN KEY ("company_id") REFERENCES "companies"("id") ON DELETE RESTRICT ON UPDATE RESTRICT;
ALTER TABLE "commercial_agreements" ADD CONSTRAINT "commercial_agreements_customer_id_fkey" FOREIGN KEY ("customer_id") REFERENCES "customers"("id") ON DELETE RESTRICT ON UPDATE RESTRICT;
ALTER TABLE "service_contracts" ADD CONSTRAINT "service_contracts_company_id_fkey" FOREIGN KEY ("company_id") REFERENCES "companies"("id") ON DELETE RESTRICT ON UPDATE RESTRICT;
ALTER TABLE "service_contracts" ADD CONSTRAINT "service_contracts_customer_id_fkey" FOREIGN KEY ("customer_id") REFERENCES "customers"("id") ON DELETE RESTRICT ON UPDATE RESTRICT;
ALTER TABLE "contract_stage_entries" ADD CONSTRAINT "contract_stage_entries_contract_id_fkey" FOREIGN KEY ("contract_id") REFERENCES "service_contracts"("id") ON DELETE CASCADE ON UPDATE RESTRICT;
ALTER TABLE "contract_modifications" ADD CONSTRAINT "contract_modifications_contract_id_fkey" FOREIGN KEY ("contract_id") REFERENCES "service_contracts"("id") ON DELETE CASCADE ON UPDATE RESTRICT;
ALTER TABLE "contract_service_links" ADD CONSTRAINT "contract_service_links_contract_id_fkey" FOREIGN KEY ("contract_id") REFERENCES "service_contracts"("id") ON DELETE CASCADE ON UPDATE RESTRICT;
ALTER TABLE "contract_service_links" ADD CONSTRAINT "contract_service_links_service_id_fkey" FOREIGN KEY ("service_id") REFERENCES "customer_services"("id") ON DELETE RESTRICT ON UPDATE RESTRICT;
ALTER TABLE "work_orders" ADD CONSTRAINT "work_orders_company_id_fkey" FOREIGN KEY ("company_id") REFERENCES "companies"("id") ON DELETE RESTRICT ON UPDATE RESTRICT;
ALTER TABLE "work_orders" ADD CONSTRAINT "work_orders_customer_id_fkey" FOREIGN KEY ("customer_id") REFERENCES "customers"("id") ON DELETE RESTRICT ON UPDATE RESTRICT;
ALTER TABLE "work_orders" ADD CONSTRAINT "work_orders_service_id_fkey" FOREIGN KEY ("service_id") REFERENCES "customer_services"("id") ON DELETE RESTRICT ON UPDATE RESTRICT;
ALTER TABLE "work_orders" ADD CONSTRAINT "work_orders_contract_id_fkey" FOREIGN KEY ("contract_id") REFERENCES "service_contracts"("id") ON DELETE RESTRICT ON UPDATE RESTRICT;
ALTER TABLE "work_orders" ADD CONSTRAINT "work_orders_supervisor_employee_id_fkey" FOREIGN KEY ("supervisor_employee_id") REFERENCES "employees"("id") ON DELETE RESTRICT ON UPDATE RESTRICT;
ALTER TABLE "work_tasks" ADD CONSTRAINT "work_tasks_company_id_fkey" FOREIGN KEY ("company_id") REFERENCES "companies"("id") ON DELETE RESTRICT ON UPDATE RESTRICT;
ALTER TABLE "work_tasks" ADD CONSTRAINT "work_tasks_work_order_id_fkey" FOREIGN KEY ("work_order_id") REFERENCES "work_orders"("id") ON DELETE CASCADE ON UPDATE RESTRICT;
ALTER TABLE "task_assignments" ADD CONSTRAINT "task_assignments_task_id_fkey" FOREIGN KEY ("task_id") REFERENCES "work_tasks"("id") ON DELETE CASCADE ON UPDATE RESTRICT;
ALTER TABLE "task_assignments" ADD CONSTRAINT "task_assignments_employee_id_fkey" FOREIGN KEY ("employee_id") REFERENCES "employees"("id") ON DELETE RESTRICT ON UPDATE RESTRICT;
ALTER TABLE "task_status_history" ADD CONSTRAINT "task_status_history_task_id_fkey" FOREIGN KEY ("task_id") REFERENCES "work_tasks"("id") ON DELETE CASCADE ON UPDATE RESTRICT;
ALTER TABLE "task_evidences" ADD CONSTRAINT "task_evidences_task_id_fkey" FOREIGN KEY ("task_id") REFERENCES "work_tasks"("id") ON DELETE CASCADE ON UPDATE RESTRICT;
ALTER TABLE "conformity_acts" ADD CONSTRAINT "conformity_acts_task_id_fkey" FOREIGN KEY ("task_id") REFERENCES "work_tasks"("id") ON DELETE CASCADE ON UPDATE RESTRICT;
ALTER TABLE "act_signatures" ADD CONSTRAINT "act_signatures_act_id_fkey" FOREIGN KEY ("act_id") REFERENCES "conformity_acts"("id") ON DELETE CASCADE ON UPDATE RESTRICT;
ALTER TABLE "report_exports" ADD CONSTRAINT "report_exports_company_id_fkey" FOREIGN KEY ("company_id") REFERENCES "companies"("id") ON DELETE RESTRICT ON UPDATE RESTRICT;
