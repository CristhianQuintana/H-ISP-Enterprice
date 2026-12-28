CREATE TABLE "employees" (
    "id" UUID NOT NULL DEFAULT gen_random_uuid(),
    "company_id" UUID NOT NULL,
    "user_id" UUID,
    "document_type" VARCHAR(20) NOT NULL,
    "document_number" VARCHAR(30) NOT NULL,
    "first_name" VARCHAR(100) NOT NULL,
    "paternal_surname" VARCHAR(80) NOT NULL DEFAULT '',
    "maternal_surname" VARCHAR(80) NOT NULL DEFAULT '',
    "last_name" VARCHAR(150) NOT NULL,
    "birth_date" DATE,
    "sex" VARCHAR(20),
    "personal_email" VARCHAR(254),
    "corporate_email" VARCHAR(254),
    "personal_phone" VARCHAR(30),
    "corporate_phone" VARCHAR(30),
    "address" TEXT,
    "location_department" VARCHAR(80),
    "location_province" VARCHAR(80),
    "location_district" VARCHAR(80),
    "tax_id" VARCHAR(11),
    "job_title" VARCHAR(120) NOT NULL,
    "department" VARCHAR(120),
    "employment_start_date" DATE,
    "employment_type" VARCHAR(40),
    "work_modality" VARCHAR(40),
    "work_schedule" TEXT,
    "employment_status" VARCHAR(30) NOT NULL DEFAULT 'ACTIVE',
    "photo_path" TEXT,
    "photo_file_name" VARCHAR(255),
    "photo_mime_type" VARCHAR(100),
    "photo_size_bytes" BIGINT,
    "photo_updated_at" TIMESTAMPTZ(6),
    "notes" TEXT,
    "created_by_user_id" UUID,
    "updated_by_user_id" UUID,
    "created_at" TIMESTAMPTZ(6) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updated_at" TIMESTAMPTZ(6) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "deleted_at" TIMESTAMPTZ(6),
    CONSTRAINT "employees_pkey" PRIMARY KEY ("id")
);

CREATE UNIQUE INDEX "employees_user_id_key" ON "employees"("user_id");
CREATE UNIQUE INDEX "employees_company_id_document_type_document_number_key" ON "employees"("company_id", "document_type", "document_number");
CREATE INDEX "employees_company_id_employment_status_idx" ON "employees"("company_id", "employment_status");
CREATE INDEX "employees_company_id_last_name_first_name_idx" ON "employees"("company_id", "last_name", "first_name");

ALTER TABLE "employees" ADD CONSTRAINT "employees_company_id_fkey" FOREIGN KEY ("company_id") REFERENCES "companies"("id") ON DELETE RESTRICT ON UPDATE RESTRICT;
ALTER TABLE "employees" ADD CONSTRAINT "employees_user_id_fkey" FOREIGN KEY ("user_id") REFERENCES "users"("id") ON DELETE RESTRICT ON UPDATE RESTRICT;
ALTER TABLE "employees" ADD CONSTRAINT "employees_created_by_user_id_fkey" FOREIGN KEY ("created_by_user_id") REFERENCES "users"("id") ON DELETE RESTRICT ON UPDATE RESTRICT;
ALTER TABLE "employees" ADD CONSTRAINT "employees_updated_by_user_id_fkey" FOREIGN KEY ("updated_by_user_id") REFERENCES "users"("id") ON DELETE RESTRICT ON UPDATE RESTRICT;
ALTER TABLE "employees" ADD CONSTRAINT "employees_document_type_check" CHECK ("document_type" IN ('DNI', 'CE'));
ALTER TABLE "employees" ADD CONSTRAINT "employees_status_check" CHECK ("employment_status" IN ('ACTIVE', 'INACTIVE', 'TERMINATED'));
ALTER TABLE "employees" ADD CONSTRAINT "employees_photo_size_check" CHECK ("photo_size_bytes" IS NULL OR "photo_size_bytes" > 0);
