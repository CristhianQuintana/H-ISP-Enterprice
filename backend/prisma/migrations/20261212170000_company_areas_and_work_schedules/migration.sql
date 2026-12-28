CREATE TABLE "company_areas" (
  "id" UUID NOT NULL DEFAULT gen_random_uuid(),
  "company_id" UUID NOT NULL,
  "name" VARCHAR(120) NOT NULL,
  "name_key" VARCHAR(120) NOT NULL,
  "code" VARCHAR(40),
  "description" TEXT,
  "is_active" BOOLEAN NOT NULL DEFAULT true,
  "created_at" TIMESTAMPTZ(6) NOT NULL DEFAULT CURRENT_TIMESTAMP,
  "updated_at" TIMESTAMPTZ(6) NOT NULL DEFAULT CURRENT_TIMESTAMP,
  CONSTRAINT "company_areas_pkey" PRIMARY KEY ("id")
);
CREATE UNIQUE INDEX "company_areas_company_name_key" ON "company_areas"("company_id", "name_key");
ALTER TABLE "company_areas" ADD CONSTRAINT "company_areas_company_fkey" FOREIGN KEY ("company_id") REFERENCES "companies"("id") ON DELETE RESTRICT ON UPDATE RESTRICT;

ALTER TABLE "employees" ADD COLUMN "area_id" UUID;
ALTER TABLE "employees" ADD CONSTRAINT "employees_area_fkey" FOREIGN KEY ("area_id") REFERENCES "company_areas"("id") ON DELETE RESTRICT ON UPDATE RESTRICT;

CREATE TABLE "employee_work_schedules" (
  "id" UUID NOT NULL DEFAULT gen_random_uuid(),
  "employee_id" UUID NOT NULL,
  "status" VARCHAR(20) NOT NULL DEFAULT 'ACTIVE',
  "created_at" TIMESTAMPTZ(6) NOT NULL DEFAULT CURRENT_TIMESTAMP,
  "updated_at" TIMESTAMPTZ(6) NOT NULL DEFAULT CURRENT_TIMESTAMP,
  CONSTRAINT "employee_work_schedules_pkey" PRIMARY KEY ("id")
);
CREATE INDEX "employee_work_schedules_employee_idx" ON "employee_work_schedules"("employee_id", "status");
ALTER TABLE "employee_work_schedules" ADD CONSTRAINT "employee_work_schedules_employee_fkey" FOREIGN KEY ("employee_id") REFERENCES "employees"("id") ON DELETE CASCADE ON UPDATE RESTRICT;

CREATE TABLE "employee_work_schedule_days" (
  "id" UUID NOT NULL DEFAULT gen_random_uuid(),
  "schedule_id" UUID NOT NULL,
  "weekday" INTEGER NOT NULL,
  "is_working_day" BOOLEAN NOT NULL,
  "lunch_start" VARCHAR(5),
  "lunch_end" VARCHAR(5),
  CONSTRAINT "employee_work_schedule_days_pkey" PRIMARY KEY ("id"),
  CONSTRAINT "employee_work_schedule_days_weekday_check" CHECK ("weekday" BETWEEN 1 AND 7)
);
CREATE UNIQUE INDEX "employee_work_schedule_days_key" ON "employee_work_schedule_days"("schedule_id", "weekday");
ALTER TABLE "employee_work_schedule_days" ADD CONSTRAINT "employee_work_schedule_days_schedule_fkey" FOREIGN KEY ("schedule_id") REFERENCES "employee_work_schedules"("id") ON DELETE CASCADE ON UPDATE RESTRICT;

CREATE TABLE "employee_work_schedule_shifts" (
  "id" UUID NOT NULL DEFAULT gen_random_uuid(),
  "day_id" UUID NOT NULL,
  "shift_number" INTEGER NOT NULL,
  "start_time" VARCHAR(5) NOT NULL,
  "end_time" VARCHAR(5) NOT NULL,
  CONSTRAINT "employee_work_schedule_shifts_pkey" PRIMARY KEY ("id"),
  CONSTRAINT "employee_work_schedule_shifts_number_check" CHECK ("shift_number" IN (1, 2))
);
CREATE UNIQUE INDEX "employee_work_schedule_shifts_key" ON "employee_work_schedule_shifts"("day_id", "shift_number");
ALTER TABLE "employee_work_schedule_shifts" ADD CONSTRAINT "employee_work_schedule_shifts_day_fkey" FOREIGN KEY ("day_id") REFERENCES "employee_work_schedule_days"("id") ON DELETE CASCADE ON UPDATE RESTRICT;
