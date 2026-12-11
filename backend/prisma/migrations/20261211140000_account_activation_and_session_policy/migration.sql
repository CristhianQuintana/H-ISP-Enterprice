ALTER TABLE "users" ADD COLUMN "account_status" VARCHAR(32) NOT NULL DEFAULT 'ACTIVE';
ALTER TABLE "users" ADD COLUMN "activated_at" TIMESTAMPTZ(6);
UPDATE "users" SET "account_status" = CASE WHEN "is_active" THEN 'ACTIVE' ELSE 'INACTIVE' END;
ALTER TABLE "users" ADD CONSTRAINT "users_account_status_check" CHECK ("account_status" IN ('PENDING_ACTIVATION', 'ACTIVE', 'INACTIVE'));

CREATE TABLE "user_invitations" (
    "id" UUID NOT NULL DEFAULT gen_random_uuid(),
    "user_id" UUID NOT NULL,
    "token_hash" TEXT NOT NULL,
    "expires_at" TIMESTAMPTZ(6) NOT NULL,
    "used_at" TIMESTAMPTZ(6),
    "invalidated_at" TIMESTAMPTZ(6),
    "created_at" TIMESTAMPTZ(6) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    CONSTRAINT "user_invitations_pkey" PRIMARY KEY ("id")
);

CREATE UNIQUE INDEX "user_invitations_token_hash_key" ON "user_invitations"("token_hash");
CREATE INDEX "user_invitations_user_id_created_at_idx" ON "user_invitations"("user_id", "created_at");
ALTER TABLE "user_invitations" ADD CONSTRAINT "user_invitations_user_id_fkey" FOREIGN KEY ("user_id") REFERENCES "users"("id") ON DELETE RESTRICT ON UPDATE RESTRICT;

CREATE TABLE "platform_settings" (
    "id" UUID NOT NULL DEFAULT gen_random_uuid(),
    "setting_key" VARCHAR(100) NOT NULL,
    "setting_value" JSONB NOT NULL,
    "updated_at" TIMESTAMPTZ(6) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updated_by_user_id" UUID,
    CONSTRAINT "platform_settings_pkey" PRIMARY KEY ("id")
);

CREATE UNIQUE INDEX "platform_settings_setting_key_key" ON "platform_settings"("setting_key");
