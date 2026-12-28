-- Autorizaciones administrativas de H-ISP App (estado de acceso y MAC de referencia).
CREATE TABLE "mobile_app_accesses" (
  "id" UUID NOT NULL DEFAULT gen_random_uuid(),
  "employee_id" UUID NOT NULL,
  "user_id" UUID NOT NULL,
  "company_id" UUID NOT NULL,
  "status" VARCHAR(20) NOT NULL DEFAULT 'PENDING',
  "reference_mac" VARCHAR(40),
  "created_by_user_id" UUID,
  "updated_by_user_id" UUID,
  "created_at" TIMESTAMPTZ(6) NOT NULL DEFAULT CURRENT_TIMESTAMP,
  "updated_at" TIMESTAMPTZ(6) NOT NULL DEFAULT CURRENT_TIMESTAMP,
  CONSTRAINT "mobile_app_accesses_pkey" PRIMARY KEY ("id")
);

CREATE UNIQUE INDEX "mobile_app_accesses_employee_id_key" ON "mobile_app_accesses"("employee_id");
CREATE UNIQUE INDEX "mobile_app_accesses_user_id_key" ON "mobile_app_accesses"("user_id");
CREATE INDEX "mobile_app_accesses_company_status_idx" ON "mobile_app_accesses"("company_id", "status");

ALTER TABLE "mobile_app_accesses"
  ADD CONSTRAINT "mobile_app_accesses_employee_fkey"
  FOREIGN KEY ("employee_id") REFERENCES "employees"("id") ON DELETE CASCADE ON UPDATE RESTRICT;

ALTER TABLE "mobile_app_accesses"
  ADD CONSTRAINT "mobile_app_accesses_user_fkey"
  FOREIGN KEY ("user_id") REFERENCES "users"("id") ON DELETE CASCADE ON UPDATE RESTRICT;

ALTER TABLE "mobile_app_accesses"
  ADD CONSTRAINT "mobile_app_accesses_company_fkey"
  FOREIGN KEY ("company_id") REFERENCES "companies"("id") ON DELETE RESTRICT ON UPDATE RESTRICT;

ALTER TABLE "mobile_app_accesses"
  ADD CONSTRAINT "mobile_app_accesses_created_by_fkey"
  FOREIGN KEY ("created_by_user_id") REFERENCES "users"("id") ON DELETE RESTRICT ON UPDATE RESTRICT;

ALTER TABLE "mobile_app_accesses"
  ADD CONSTRAINT "mobile_app_accesses_updated_by_fkey"
  FOREIGN KEY ("updated_by_user_id") REFERENCES "users"("id") ON DELETE RESTRICT ON UPDATE RESTRICT;
