-- Plantillas de flujo contractual y registro comercial de contratos

CREATE TABLE "flow_templates" (
    "id" UUID NOT NULL DEFAULT gen_random_uuid(),
    "name" VARCHAR(160) NOT NULL,
    "description" TEXT,
    "flow_type" VARCHAR(40) NOT NULL,
    "status" VARCHAR(40) NOT NULL DEFAULT 'DRAFT',
    "current_version" INTEGER NOT NULL DEFAULT 0,
    "created_by_user_id" UUID NOT NULL,
    "created_at" TIMESTAMPTZ(6) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updated_at" TIMESTAMPTZ(6) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "deleted_at" TIMESTAMPTZ(6),

    CONSTRAINT "flow_templates_pkey" PRIMARY KEY ("id")
);

CREATE TABLE "flow_template_versions" (
    "id" UUID NOT NULL DEFAULT gen_random_uuid(),
    "template_id" UUID NOT NULL,
    "version_number" INTEGER NOT NULL,
    "status" VARCHAR(40) NOT NULL DEFAULT 'DRAFT',
    "published_by_user_id" UUID,
    "published_at" TIMESTAMPTZ(6),
    "created_at" TIMESTAMPTZ(6) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updated_at" TIMESTAMPTZ(6) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "flow_template_versions_pkey" PRIMARY KEY ("id")
);

CREATE TABLE "flow_stages" (
    "id" UUID NOT NULL DEFAULT gen_random_uuid(),
    "template_version_id" UUID NOT NULL,
    "name" VARCHAR(160) NOT NULL,
    "description" TEXT,
    "default_responsible_role" VARCHAR(80),
    "position" INTEGER NOT NULL,
    "advance_rule" VARCHAR(40) NOT NULL DEFAULT 'ALL_REQUIREMENTS',
    "approval_mode" VARCHAR(40),
    "published_status" VARCHAR(40) NOT NULL DEFAULT 'DRAFT',
    "created_at" TIMESTAMPTZ(6) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updated_at" TIMESTAMPTZ(6) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "flow_stages_pkey" PRIMARY KEY ("id")
);

CREATE TABLE "flow_stage_blocks" (
    "id" UUID NOT NULL DEFAULT gen_random_uuid(),
    "stage_id" UUID NOT NULL,
    "block_type" VARCHAR(40) NOT NULL,
    "title" VARCHAR(160),
    "position" INTEGER NOT NULL,
    "configuration" JSONB NOT NULL DEFAULT '{}',
    "created_at" TIMESTAMPTZ(6) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updated_at" TIMESTAMPTZ(6) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "flow_stage_blocks_pkey" PRIMARY KEY ("id")
);

CREATE TABLE "commercial_contracts" (
    "id" UUID NOT NULL DEFAULT gen_random_uuid(),
    "company_id" UUID NOT NULL,
    "contract_number" VARCHAR(80) NOT NULL,
    "registration_date" DATE NOT NULL,
    "document_type" VARCHAR(40) NOT NULL,
    "service_order_number" VARCHAR(80),
    "status" VARCHAR(40) NOT NULL DEFAULT 'ACTIVE',
    "counterparty_name" VARCHAR(200),
    "object_description" TEXT,
    "amount" DECIMAL(14,2),
    "currency" VARCHAR(3),
    "internal_owner_label" VARCHAR(150),
    "effective_start_date" DATE,
    "expiration_date" DATE,
    "document_references" TEXT,
    "internal_notes" TEXT,
    "flow_template_id" UUID NOT NULL,
    "flow_template_version_id" UUID,
    "flow_linked_at" TIMESTAMPTZ(6),
    "flow_linked_by_user_id" UUID,
    "created_by_user_id" UUID NOT NULL,
    "updated_by_user_id" UUID,
    "created_at" TIMESTAMPTZ(6) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updated_at" TIMESTAMPTZ(6) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "deleted_at" TIMESTAMPTZ(6),

    CONSTRAINT "commercial_contracts_pkey" PRIMARY KEY ("id")
);

CREATE INDEX "flow_templates_status_flow_type_idx" ON "flow_templates"("status", "flow_type");
CREATE INDEX "flow_templates_deleted_at_updated_at_idx" ON "flow_templates"("deleted_at", "updated_at");
CREATE UNIQUE INDEX "flow_template_versions_template_id_version_number_key" ON "flow_template_versions"("template_id", "version_number");
CREATE INDEX "flow_template_versions_template_id_status_idx" ON "flow_template_versions"("template_id", "status");
CREATE INDEX "flow_stages_template_version_id_position_idx" ON "flow_stages"("template_version_id", "position");
CREATE INDEX "flow_stage_blocks_stage_id_position_idx" ON "flow_stage_blocks"("stage_id", "position");
CREATE UNIQUE INDEX "commercial_contracts_company_id_contract_number_key" ON "commercial_contracts"("company_id", "contract_number");
CREATE INDEX "commercial_contracts_company_id_status_document_type_idx" ON "commercial_contracts"("company_id", "status", "document_type");
CREATE INDEX "commercial_contracts_expiration_date_idx" ON "commercial_contracts"("expiration_date");
CREATE INDEX "commercial_contracts_flow_template_id_idx" ON "commercial_contracts"("flow_template_id");
CREATE INDEX "commercial_contracts_deleted_at_created_at_idx" ON "commercial_contracts"("deleted_at", "created_at");

ALTER TABLE "flow_templates" ADD CONSTRAINT "flow_templates_created_by_user_id_fkey" FOREIGN KEY ("created_by_user_id") REFERENCES "users"("id") ON DELETE RESTRICT ON UPDATE RESTRICT;
ALTER TABLE "flow_template_versions" ADD CONSTRAINT "flow_template_versions_template_id_fkey" FOREIGN KEY ("template_id") REFERENCES "flow_templates"("id") ON DELETE CASCADE ON UPDATE RESTRICT;
ALTER TABLE "flow_template_versions" ADD CONSTRAINT "flow_template_versions_published_by_user_id_fkey" FOREIGN KEY ("published_by_user_id") REFERENCES "users"("id") ON DELETE RESTRICT ON UPDATE RESTRICT;
ALTER TABLE "flow_stages" ADD CONSTRAINT "flow_stages_template_version_id_fkey" FOREIGN KEY ("template_version_id") REFERENCES "flow_template_versions"("id") ON DELETE CASCADE ON UPDATE RESTRICT;
ALTER TABLE "flow_stage_blocks" ADD CONSTRAINT "flow_stage_blocks_stage_id_fkey" FOREIGN KEY ("stage_id") REFERENCES "flow_stages"("id") ON DELETE CASCADE ON UPDATE RESTRICT;
ALTER TABLE "commercial_contracts" ADD CONSTRAINT "commercial_contracts_company_id_fkey" FOREIGN KEY ("company_id") REFERENCES "companies"("id") ON DELETE RESTRICT ON UPDATE RESTRICT;
ALTER TABLE "commercial_contracts" ADD CONSTRAINT "commercial_contracts_flow_template_id_fkey" FOREIGN KEY ("flow_template_id") REFERENCES "flow_templates"("id") ON DELETE RESTRICT ON UPDATE RESTRICT;
ALTER TABLE "commercial_contracts" ADD CONSTRAINT "commercial_contracts_flow_template_version_id_fkey" FOREIGN KEY ("flow_template_version_id") REFERENCES "flow_template_versions"("id") ON DELETE RESTRICT ON UPDATE RESTRICT;
ALTER TABLE "commercial_contracts" ADD CONSTRAINT "commercial_contracts_created_by_user_id_fkey" FOREIGN KEY ("created_by_user_id") REFERENCES "users"("id") ON DELETE RESTRICT ON UPDATE RESTRICT;
ALTER TABLE "commercial_contracts" ADD CONSTRAINT "commercial_contracts_updated_by_user_id_fkey" FOREIGN KEY ("updated_by_user_id") REFERENCES "users"("id") ON DELETE RESTRICT ON UPDATE RESTRICT;
ALTER TABLE "commercial_contracts" ADD CONSTRAINT "commercial_contracts_flow_linked_by_user_id_fkey" FOREIGN KEY ("flow_linked_by_user_id") REFERENCES "users"("id") ON DELETE RESTRICT ON UPDATE RESTRICT;
