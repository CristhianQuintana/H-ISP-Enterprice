-- Extend work_tasks for standalone registration, summary drawer and soft delete.
ALTER TABLE "work_tasks" ADD COLUMN IF NOT EXISTS "code" VARCHAR(40);
ALTER TABLE "work_tasks" ADD COLUMN IF NOT EXISTS "customer_id" UUID;
ALTER TABLE "work_tasks" ADD COLUMN IF NOT EXISTS "predecessor_task_id" UUID;
ALTER TABLE "work_tasks" ADD COLUMN IF NOT EXISTS "task_type" VARCHAR(40) NOT NULL DEFAULT 'OTHER';
ALTER TABLE "work_tasks" ADD COLUMN IF NOT EXISTS "internal_notes" TEXT;
ALTER TABLE "work_tasks" ADD COLUMN IF NOT EXISTS "priority" VARCHAR(40) NOT NULL DEFAULT 'NORMAL';
ALTER TABLE "work_tasks" ADD COLUMN IF NOT EXISTS "progress" INTEGER NOT NULL DEFAULT 0;
ALTER TABLE "work_tasks" ADD COLUMN IF NOT EXISTS "created_by_user_id" UUID;
ALTER TABLE "work_tasks" ADD COLUMN IF NOT EXISTS "deleted_at" TIMESTAMPTZ(6);

-- Backfill codes for existing rows before enforcing uniqueness.
UPDATE "work_tasks" t
SET "code" = 'TAR-' || to_char(t."created_at" AT TIME ZONE 'America/Lima', 'YYYY') || '-' || upper(substr(replace(t."id"::text, '-', ''), 1, 6))
WHERE t."code" IS NULL OR btrim(t."code") = '';

ALTER TABLE "work_tasks" ALTER COLUMN "code" SET NOT NULL;

-- Make work_order optional.
ALTER TABLE "work_tasks" ALTER COLUMN "work_order_id" DROP NOT NULL;
ALTER TABLE "work_tasks" DROP CONSTRAINT IF EXISTS "work_tasks_work_order_id_fkey";
ALTER TABLE "work_tasks"
  ADD CONSTRAINT "work_tasks_work_order_id_fkey"
  FOREIGN KEY ("work_order_id") REFERENCES "work_orders"("id")
  ON DELETE SET NULL ON UPDATE RESTRICT;

ALTER TABLE "work_tasks"
  ADD CONSTRAINT "work_tasks_customer_id_fkey"
  FOREIGN KEY ("customer_id") REFERENCES "customers"("id")
  ON DELETE RESTRICT ON UPDATE RESTRICT;

ALTER TABLE "work_tasks"
  ADD CONSTRAINT "work_tasks_predecessor_task_id_fkey"
  FOREIGN KEY ("predecessor_task_id") REFERENCES "work_tasks"("id")
  ON DELETE RESTRICT ON UPDATE RESTRICT;

CREATE UNIQUE INDEX IF NOT EXISTS "work_tasks_company_id_code_key" ON "work_tasks"("company_id", "code");
CREATE INDEX IF NOT EXISTS "work_tasks_company_id_status_deleted_at_idx" ON "work_tasks"("company_id", "status", "deleted_at");
CREATE INDEX IF NOT EXISTS "work_tasks_customer_id_idx" ON "work_tasks"("customer_id");
CREATE INDEX IF NOT EXISTS "work_tasks_predecessor_task_id_idx" ON "work_tasks"("predecessor_task_id");

-- Normalize legacy statuses toward dashboard vocabulary.
UPDATE "work_tasks" SET "status" = 'PENDING' WHERE "status" IN ('ASSIGNED', 'PLANNED', 'OPEN');
ALTER TABLE "work_tasks" ALTER COLUMN "status" SET DEFAULT 'PENDING';
ALTER TABLE "work_tasks" ALTER COLUMN "title" TYPE VARCHAR(200);

CREATE TABLE IF NOT EXISTS "task_checklist_items" (
  "id" UUID NOT NULL DEFAULT gen_random_uuid(),
  "task_id" UUID NOT NULL,
  "title" VARCHAR(240) NOT NULL,
  "position" INTEGER NOT NULL DEFAULT 0,
  "is_required" BOOLEAN NOT NULL DEFAULT true,
  "completed" BOOLEAN NOT NULL DEFAULT false,
  "completed_at" TIMESTAMPTZ(6),
  "completed_by_user_id" UUID,
  "created_at" TIMESTAMPTZ(6) NOT NULL DEFAULT CURRENT_TIMESTAMP,
  CONSTRAINT "task_checklist_items_pkey" PRIMARY KEY ("id"),
  CONSTRAINT "task_checklist_items_task_id_fkey" FOREIGN KEY ("task_id") REFERENCES "work_tasks"("id") ON DELETE CASCADE ON UPDATE RESTRICT
);

CREATE INDEX IF NOT EXISTS "task_checklist_items_task_id_position_idx" ON "task_checklist_items"("task_id", "position");

CREATE TABLE IF NOT EXISTS "task_evidence_requirements" (
  "id" UUID NOT NULL DEFAULT gen_random_uuid(),
  "task_id" UUID NOT NULL,
  "stage" VARCHAR(40) NOT NULL,
  "required_count" INTEGER NOT NULL DEFAULT 0,
  "is_required" BOOLEAN NOT NULL DEFAULT false,
  "position" INTEGER NOT NULL DEFAULT 0,
  CONSTRAINT "task_evidence_requirements_pkey" PRIMARY KEY ("id"),
  CONSTRAINT "task_evidence_requirements_task_id_fkey" FOREIGN KEY ("task_id") REFERENCES "work_tasks"("id") ON DELETE CASCADE ON UPDATE RESTRICT
);

CREATE UNIQUE INDEX IF NOT EXISTS "task_evidence_requirements_task_id_stage_key" ON "task_evidence_requirements"("task_id", "stage");
CREATE INDEX IF NOT EXISTS "task_evidence_requirements_task_id_idx" ON "task_evidence_requirements"("task_id");
