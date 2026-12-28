-- Instancia de ejecución del flujo por contrato

CREATE TABLE "contract_flow_instances" (
    "id" UUID NOT NULL DEFAULT gen_random_uuid(),
    "contract_id" UUID NOT NULL,
    "flow_template_id" UUID NOT NULL,
    "flow_template_version_id" UUID NOT NULL,
    "status" VARCHAR(40) NOT NULL DEFAULT 'IN_PROGRESS',
    "started_at" TIMESTAMPTZ(6) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "completed_at" TIMESTAMPTZ(6),
    "created_by_user_id" UUID NOT NULL,
    "created_at" TIMESTAMPTZ(6) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updated_at" TIMESTAMPTZ(6) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "contract_flow_instances_pkey" PRIMARY KEY ("id")
);

CREATE TABLE "contract_flow_stages" (
    "id" UUID NOT NULL DEFAULT gen_random_uuid(),
    "instance_id" UUID NOT NULL,
    "source_template_stage_id" UUID,
    "sequence" INTEGER NOT NULL,
    "name" VARCHAR(160) NOT NULL,
    "description" TEXT,
    "default_responsible_role" VARCHAR(80),
    "advance_rule" VARCHAR(40) NOT NULL,
    "approval_mode" VARCHAR(40),
    "status" VARCHAR(40) NOT NULL DEFAULT 'PENDING',
    "definition_json" JSONB NOT NULL,
    "execution_json" JSONB NOT NULL DEFAULT '{}',
    "started_at" TIMESTAMPTZ(6),
    "due_at" TIMESTAMPTZ(6),
    "completed_at" TIMESTAMPTZ(6),
    "completed_by_user_id" UUID,
    "created_at" TIMESTAMPTZ(6) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updated_at" TIMESTAMPTZ(6) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "contract_flow_stages_pkey" PRIMARY KEY ("id")
);

CREATE TABLE "contract_flow_events" (
    "id" UUID NOT NULL DEFAULT gen_random_uuid(),
    "instance_id" UUID NOT NULL,
    "stage_id" UUID,
    "event_type" VARCHAR(80) NOT NULL,
    "description" TEXT NOT NULL,
    "metadata" JSONB NOT NULL DEFAULT '{}',
    "actor_user_id" UUID NOT NULL,
    "created_at" TIMESTAMPTZ(6) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "contract_flow_events_pkey" PRIMARY KEY ("id")
);

CREATE UNIQUE INDEX "contract_flow_instances_contract_id_key" ON "contract_flow_instances"("contract_id");
CREATE INDEX "contract_flow_instances_flow_template_id_idx" ON "contract_flow_instances"("flow_template_id");
CREATE INDEX "contract_flow_instances_status_idx" ON "contract_flow_instances"("status");
CREATE UNIQUE INDEX "contract_flow_stages_instance_id_sequence_key" ON "contract_flow_stages"("instance_id", "sequence");
CREATE INDEX "contract_flow_stages_instance_id_status_idx" ON "contract_flow_stages"("instance_id", "status");
CREATE INDEX "contract_flow_events_instance_id_created_at_idx" ON "contract_flow_events"("instance_id", "created_at");
CREATE INDEX "contract_flow_events_stage_id_created_at_idx" ON "contract_flow_events"("stage_id", "created_at");

ALTER TABLE "contract_flow_instances" ADD CONSTRAINT "contract_flow_instances_contract_id_fkey" FOREIGN KEY ("contract_id") REFERENCES "commercial_contracts"("id") ON DELETE CASCADE ON UPDATE RESTRICT;
ALTER TABLE "contract_flow_instances" ADD CONSTRAINT "contract_flow_instances_flow_template_id_fkey" FOREIGN KEY ("flow_template_id") REFERENCES "flow_templates"("id") ON DELETE RESTRICT ON UPDATE RESTRICT;
ALTER TABLE "contract_flow_instances" ADD CONSTRAINT "contract_flow_instances_flow_template_version_id_fkey" FOREIGN KEY ("flow_template_version_id") REFERENCES "flow_template_versions"("id") ON DELETE RESTRICT ON UPDATE RESTRICT;
ALTER TABLE "contract_flow_instances" ADD CONSTRAINT "contract_flow_instances_created_by_user_id_fkey" FOREIGN KEY ("created_by_user_id") REFERENCES "users"("id") ON DELETE RESTRICT ON UPDATE RESTRICT;
ALTER TABLE "contract_flow_stages" ADD CONSTRAINT "contract_flow_stages_instance_id_fkey" FOREIGN KEY ("instance_id") REFERENCES "contract_flow_instances"("id") ON DELETE CASCADE ON UPDATE RESTRICT;
ALTER TABLE "contract_flow_stages" ADD CONSTRAINT "contract_flow_stages_completed_by_user_id_fkey" FOREIGN KEY ("completed_by_user_id") REFERENCES "users"("id") ON DELETE RESTRICT ON UPDATE RESTRICT;
ALTER TABLE "contract_flow_events" ADD CONSTRAINT "contract_flow_events_instance_id_fkey" FOREIGN KEY ("instance_id") REFERENCES "contract_flow_instances"("id") ON DELETE CASCADE ON UPDATE RESTRICT;
ALTER TABLE "contract_flow_events" ADD CONSTRAINT "contract_flow_events_stage_id_fkey" FOREIGN KEY ("stage_id") REFERENCES "contract_flow_stages"("id") ON DELETE SET NULL ON UPDATE RESTRICT;
ALTER TABLE "contract_flow_events" ADD CONSTRAINT "contract_flow_events_actor_user_id_fkey" FOREIGN KEY ("actor_user_id") REFERENCES "users"("id") ON DELETE RESTRICT ON UPDATE RESTRICT;
