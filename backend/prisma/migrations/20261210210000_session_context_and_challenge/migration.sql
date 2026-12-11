-- Session company context and CSRF verifier. Preserve audit_logs append-only trigger.
ALTER TABLE "user_sessions" ADD COLUMN "active_company_id" UUID;
ALTER TABLE "user_sessions" ADD COLUMN "csrf_token_hash" TEXT NOT NULL;

ALTER TABLE "user_sessions"
  ADD CONSTRAINT "user_sessions_active_company_id_fkey"
  FOREIGN KEY ("active_company_id") REFERENCES "companies"("id")
  ON DELETE RESTRICT ON UPDATE RESTRICT;

ALTER TABLE "user_verification_codes" ADD COLUMN "challenge_id" UUID NOT NULL;
ALTER TABLE "user_verification_codes" ADD COLUMN "invalidated_at" TIMESTAMPTZ(6);

CREATE INDEX "user_verification_codes_challenge_id_idx"
  ON "user_verification_codes"("challenge_id");
