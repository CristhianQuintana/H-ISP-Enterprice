-- Archivos del contrato formal y procesos precontractuales de seguimiento.

ALTER TABLE "commercial_contracts" ALTER COLUMN "flow_template_id" DROP NOT NULL;

CREATE TABLE "commercial_contract_files" (
    "id" UUID NOT NULL DEFAULT gen_random_uuid(),
    "contract_id" UUID NOT NULL,
    "original_name" VARCHAR(255) NOT NULL,
    "stored_name" VARCHAR(255) NOT NULL,
    "mime_type" VARCHAR(120) NOT NULL,
    "size_bytes" INTEGER NOT NULL,
    "storage_path" TEXT NOT NULL,
    "uploaded_by_user_id" UUID NOT NULL,
    "created_at" TIMESTAMPTZ(6) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "deleted_at" TIMESTAMPTZ(6),

    CONSTRAINT "commercial_contract_files_pkey" PRIMARY KEY ("id")
);

CREATE INDEX "commercial_contract_files_contract_id_deleted_at_idx" ON "commercial_contract_files"("contract_id", "deleted_at");

ALTER TABLE "commercial_contract_files" ADD CONSTRAINT "commercial_contract_files_contract_id_fkey" FOREIGN KEY ("contract_id") REFERENCES "commercial_contracts"("id") ON DELETE CASCADE ON UPDATE RESTRICT;
ALTER TABLE "commercial_contract_files" ADD CONSTRAINT "commercial_contract_files_uploaded_by_user_id_fkey" FOREIGN KEY ("uploaded_by_user_id") REFERENCES "users"("id") ON DELETE RESTRICT ON UPDATE RESTRICT;

CREATE TABLE "contractual_processes" (
    "id" UUID NOT NULL DEFAULT gen_random_uuid(),
    "company_id" UUID NOT NULL,
    "code" VARCHAR(40) NOT NULL,
    "record_status" VARCHAR(40) NOT NULL DEFAULT 'OPEN',
    "counterparty_type" VARCHAR(40) NOT NULL,
    "counterparty_name" VARCHAR(200) NOT NULL,
    "document_number" VARCHAR(20) NOT NULL,
    "contact_name" VARCHAR(150),
    "contact_email" VARCHAR(254),
    "contact_phone" VARCHAR(40),
    "object_description" VARCHAR(400) NOT NULL,
    "initial_notes" TEXT,
    "priority" VARCHAR(20) NOT NULL DEFAULT 'NORMAL',
    "start_date" DATE NOT NULL,
    "flow_template_id" UUID NOT NULL,
    "flow_template_version_id" UUID NOT NULL,
    "flow_linked_at" TIMESTAMPTZ(6) NOT NULL,
    "flow_status_at_link" VARCHAR(40) NOT NULL,
    "current_owner_label" VARCHAR(150),
    "created_by_user_id" UUID NOT NULL,
    "updated_by_user_id" UUID,
    "created_at" TIMESTAMPTZ(6) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updated_at" TIMESTAMPTZ(6) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "deleted_at" TIMESTAMPTZ(6),

    CONSTRAINT "contractual_processes_pkey" PRIMARY KEY ("id")
);

CREATE UNIQUE INDEX "contractual_processes_code_key" ON "contractual_processes"("code");
CREATE INDEX "contractual_processes_company_id_record_status_idx" ON "contractual_processes"("company_id", "record_status");
CREATE INDEX "contractual_processes_flow_template_id_idx" ON "contractual_processes"("flow_template_id");
CREATE INDEX "contractual_processes_deleted_at_created_at_idx" ON "contractual_processes"("deleted_at", "created_at");

ALTER TABLE "contractual_processes" ADD CONSTRAINT "contractual_processes_company_id_fkey" FOREIGN KEY ("company_id") REFERENCES "companies"("id") ON DELETE RESTRICT ON UPDATE RESTRICT;
ALTER TABLE "contractual_processes" ADD CONSTRAINT "contractual_processes_flow_template_id_fkey" FOREIGN KEY ("flow_template_id") REFERENCES "flow_templates"("id") ON DELETE RESTRICT ON UPDATE RESTRICT;
ALTER TABLE "contractual_processes" ADD CONSTRAINT "contractual_processes_flow_template_version_id_fkey" FOREIGN KEY ("flow_template_version_id") REFERENCES "flow_template_versions"("id") ON DELETE RESTRICT ON UPDATE RESTRICT;
ALTER TABLE "contractual_processes" ADD CONSTRAINT "contractual_processes_created_by_user_id_fkey" FOREIGN KEY ("created_by_user_id") REFERENCES "users"("id") ON DELETE RESTRICT ON UPDATE RESTRICT;
ALTER TABLE "contractual_processes" ADD CONSTRAINT "contractual_processes_updated_by_user_id_fkey" FOREIGN KEY ("updated_by_user_id") REFERENCES "users"("id") ON DELETE RESTRICT ON UPDATE RESTRICT;

CREATE TABLE "contractual_process_owners" (
    "id" UUID NOT NULL DEFAULT gen_random_uuid(),
    "process_id" UUID NOT NULL,
    "employee_id" UUID NOT NULL,
    "created_at" TIMESTAMPTZ(6) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "contractual_process_owners_pkey" PRIMARY KEY ("id")
);

CREATE UNIQUE INDEX "contractual_process_owners_process_id_employee_id_key" ON "contractual_process_owners"("process_id", "employee_id");
CREATE INDEX "contractual_process_owners_employee_id_idx" ON "contractual_process_owners"("employee_id");

ALTER TABLE "contractual_process_owners" ADD CONSTRAINT "contractual_process_owners_process_id_fkey" FOREIGN KEY ("process_id") REFERENCES "contractual_processes"("id") ON DELETE CASCADE ON UPDATE RESTRICT;
ALTER TABLE "contractual_process_owners" ADD CONSTRAINT "contractual_process_owners_employee_id_fkey" FOREIGN KEY ("employee_id") REFERENCES "employees"("id") ON DELETE RESTRICT ON UPDATE RESTRICT;

ALTER TABLE "contract_flow_instances" ALTER COLUMN "contract_id" DROP NOT NULL;
ALTER TABLE "contract_flow_instances" ADD COLUMN "process_id" UUID;
CREATE UNIQUE INDEX "contract_flow_instances_process_id_key" ON "contract_flow_instances"("process_id");
ALTER TABLE "contract_flow_instances" ADD CONSTRAINT "contract_flow_instances_process_id_fkey" FOREIGN KEY ("process_id") REFERENCES "contractual_processes"("id") ON DELETE CASCADE ON UPDATE RESTRICT;
ALTER TABLE "contract_flow_instances" ADD CONSTRAINT "contract_flow_instances_owner_chk" CHECK (
  ("contract_id" IS NOT NULL AND "process_id" IS NULL)
  OR ("contract_id" IS NULL AND "process_id" IS NOT NULL)
);
