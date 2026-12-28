ALTER TABLE "work_tasks" ADD COLUMN IF NOT EXISTS "approval_status" VARCHAR(40) NOT NULL DEFAULT 'NONE';
ALTER TABLE "work_tasks" ADD COLUMN IF NOT EXISTS "approved_by_user_id" UUID;
ALTER TABLE "work_tasks" ADD COLUMN IF NOT EXISTS "approved_at" TIMESTAMPTZ(6);
ALTER TABLE "work_tasks" ADD COLUMN IF NOT EXISTS "approval_comment" TEXT;
CREATE INDEX IF NOT EXISTS "work_tasks_approval_status_idx" ON "work_tasks"("approval_status");

CREATE TABLE IF NOT EXISTS "task_comments" (
  "id" UUID NOT NULL DEFAULT gen_random_uuid(),
  "task_id" UUID NOT NULL,
  "employee_id" UUID,
  "stage" VARCHAR(40),
  "body" TEXT NOT NULL,
  "created_by_user_id" UUID NOT NULL,
  "created_at" TIMESTAMPTZ(6) NOT NULL DEFAULT CURRENT_TIMESTAMP,
  CONSTRAINT "task_comments_pkey" PRIMARY KEY ("id"),
  CONSTRAINT "task_comments_task_id_fkey" FOREIGN KEY ("task_id") REFERENCES "work_tasks"("id") ON DELETE CASCADE ON UPDATE RESTRICT
);
CREATE INDEX IF NOT EXISTS "task_comments_task_id_created_at_idx" ON "task_comments"("task_id", "created_at");

CREATE TABLE IF NOT EXISTS "technician_location_reports" (
  "id" UUID NOT NULL DEFAULT gen_random_uuid(),
  "company_id" UUID NOT NULL,
  "employee_id" UUID NOT NULL,
  "task_id" UUID,
  "latitude" DECIMAL(9,6) NOT NULL,
  "longitude" DECIMAL(9,6) NOT NULL,
  "accuracy_meters" DECIMAL(8,2),
  "device_id" VARCHAR(120),
  "recorded_at" TIMESTAMPTZ(6) NOT NULL,
  "created_at" TIMESTAMPTZ(6) NOT NULL DEFAULT CURRENT_TIMESTAMP,
  CONSTRAINT "technician_location_reports_pkey" PRIMARY KEY ("id"),
  CONSTRAINT "technician_location_reports_employee_id_fkey" FOREIGN KEY ("employee_id") REFERENCES "employees"("id") ON DELETE CASCADE ON UPDATE RESTRICT,
  CONSTRAINT "technician_location_reports_task_id_fkey" FOREIGN KEY ("task_id") REFERENCES "work_tasks"("id") ON DELETE SET NULL ON UPDATE RESTRICT
);
CREATE INDEX IF NOT EXISTS "technician_location_reports_employee_id_recorded_at_idx" ON "technician_location_reports"("employee_id", "recorded_at");
CREATE INDEX IF NOT EXISTS "technician_location_reports_company_id_recorded_at_idx" ON "technician_location_reports"("company_id", "recorded_at");
CREATE INDEX IF NOT EXISTS "technician_location_reports_task_id_idx" ON "technician_location_reports"("task_id");
