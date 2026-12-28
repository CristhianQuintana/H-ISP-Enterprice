-- Existing users keep their previous authorization behavior.
ALTER TABLE "users"
  ADD COLUMN "scoped_access" BOOLEAN NOT NULL DEFAULT false,
  ADD COLUMN "credential_mode" VARCHAR(20);

ALTER TABLE "users"
  ADD CONSTRAINT "users_credential_mode_check"
  CHECK ("credential_mode" IS NULL OR "credential_mode" IN ('invitation', 'admin_password'));

CREATE TABLE "user_permission_overrides" (
  "user_id" UUID NOT NULL,
  "permission_id" UUID NOT NULL,
  "is_granted" BOOLEAN NOT NULL,
  "granted_by_user_id" UUID NOT NULL,
  "created_at" TIMESTAMPTZ(6) NOT NULL DEFAULT CURRENT_TIMESTAMP,
  CONSTRAINT "user_permission_overrides_pkey" PRIMARY KEY ("user_id", "permission_id")
);

CREATE INDEX "user_permission_overrides_permission_id_idx"
  ON "user_permission_overrides"("permission_id");

ALTER TABLE "user_permission_overrides"
  ADD CONSTRAINT "user_permission_overrides_user_id_fkey"
  FOREIGN KEY ("user_id") REFERENCES "users"("id") ON DELETE CASCADE ON UPDATE RESTRICT;

ALTER TABLE "user_permission_overrides"
  ADD CONSTRAINT "user_permission_overrides_permission_id_fkey"
  FOREIGN KEY ("permission_id") REFERENCES "permissions"("id") ON DELETE CASCADE ON UPDATE RESTRICT;
