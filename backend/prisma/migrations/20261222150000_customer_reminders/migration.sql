-- Recordatorios automáticos de clientes, sesiones de WhatsApp y cola de envíos.
CREATE TABLE "whatsapp_sessions" (
  "id" UUID NOT NULL DEFAULT gen_random_uuid(),
  "company_id" UUID NOT NULL,
  "label" VARCHAR(120) NOT NULL,
  "session_name" VARCHAR(80) NOT NULL,
  "phone_e164" VARCHAR(20),
  "status" VARCHAR(20) NOT NULL DEFAULT 'DISCONNECTED',
  "last_error" TEXT,
  "created_at" TIMESTAMPTZ(6) NOT NULL DEFAULT CURRENT_TIMESTAMP,
  "updated_at" TIMESTAMPTZ(6) NOT NULL DEFAULT CURRENT_TIMESTAMP,
  CONSTRAINT "whatsapp_sessions_pkey" PRIMARY KEY ("id")
);

CREATE UNIQUE INDEX "whatsapp_sessions_company_id_session_name_key" ON "whatsapp_sessions"("company_id", "session_name");
CREATE INDEX "whatsapp_sessions_company_id_status_idx" ON "whatsapp_sessions"("company_id", "status");

ALTER TABLE "whatsapp_sessions"
  ADD CONSTRAINT "whatsapp_sessions_company_id_fkey"
  FOREIGN KEY ("company_id") REFERENCES "companies"("id") ON DELETE RESTRICT ON UPDATE RESTRICT;

CREATE TABLE "customer_reminder_rules" (
  "id" UUID NOT NULL DEFAULT gen_random_uuid(),
  "company_id" UUID NOT NULL,
  "name" VARCHAR(120) NOT NULL,
  "description" VARCHAR(240),
  "event_code" VARCHAR(40) NOT NULL,
  "status" VARCHAR(20) NOT NULL DEFAULT 'ACTIVE',
  "whatsapp_session_id" UUID NOT NULL,
  "recipient_mode" VARCHAR(20) NOT NULL,
  "audience_type" VARCHAR(20),
  "audience_filters" JSONB NOT NULL DEFAULT '{}',
  "message_body" TEXT NOT NULL,
  "created_by_user_id" UUID NOT NULL,
  "updated_by_user_id" UUID,
  "created_at" TIMESTAMPTZ(6) NOT NULL DEFAULT CURRENT_TIMESTAMP,
  "updated_at" TIMESTAMPTZ(6) NOT NULL DEFAULT CURRENT_TIMESTAMP,
  "deleted_at" TIMESTAMPTZ(6),
  CONSTRAINT "customer_reminder_rules_pkey" PRIMARY KEY ("id")
);

CREATE INDEX "customer_reminder_rules_company_id_status_deleted_at_idx" ON "customer_reminder_rules"("company_id", "status", "deleted_at");
CREATE INDEX "customer_reminder_rules_whatsapp_session_id_idx" ON "customer_reminder_rules"("whatsapp_session_id");

ALTER TABLE "customer_reminder_rules"
  ADD CONSTRAINT "customer_reminder_rules_company_id_fkey"
  FOREIGN KEY ("company_id") REFERENCES "companies"("id") ON DELETE RESTRICT ON UPDATE RESTRICT,
  ADD CONSTRAINT "customer_reminder_rules_whatsapp_session_id_fkey"
  FOREIGN KEY ("whatsapp_session_id") REFERENCES "whatsapp_sessions"("id") ON DELETE RESTRICT ON UPDATE RESTRICT,
  ADD CONSTRAINT "customer_reminder_rules_created_by_user_id_fkey"
  FOREIGN KEY ("created_by_user_id") REFERENCES "users"("id") ON DELETE RESTRICT ON UPDATE RESTRICT,
  ADD CONSTRAINT "customer_reminder_rules_updated_by_user_id_fkey"
  FOREIGN KEY ("updated_by_user_id") REFERENCES "users"("id") ON DELETE RESTRICT ON UPDATE RESTRICT;

CREATE TABLE "customer_reminder_moments" (
  "id" UUID NOT NULL DEFAULT gen_random_uuid(),
  "rule_id" UUID NOT NULL,
  "sequence" INTEGER NOT NULL,
  "amount" INTEGER NOT NULL,
  "unit" VARCHAR(10) NOT NULL,
  "direction" VARCHAR(10) NOT NULL,
  CONSTRAINT "customer_reminder_moments_pkey" PRIMARY KEY ("id")
);

CREATE UNIQUE INDEX "customer_reminder_moments_rule_id_sequence_key" ON "customer_reminder_moments"("rule_id", "sequence");
CREATE UNIQUE INDEX "customer_reminder_moments_rule_id_amount_unit_direction_key" ON "customer_reminder_moments"("rule_id", "amount", "unit", "direction");

ALTER TABLE "customer_reminder_moments"
  ADD CONSTRAINT "customer_reminder_moments_rule_id_fkey"
  FOREIGN KEY ("rule_id") REFERENCES "customer_reminder_rules"("id") ON DELETE CASCADE ON UPDATE RESTRICT;

CREATE TABLE "customer_reminder_recipients" (
  "rule_id" UUID NOT NULL,
  "customer_id" UUID NOT NULL,
  CONSTRAINT "customer_reminder_recipients_pkey" PRIMARY KEY ("rule_id", "customer_id")
);

CREATE INDEX "customer_reminder_recipients_customer_id_idx" ON "customer_reminder_recipients"("customer_id");

ALTER TABLE "customer_reminder_recipients"
  ADD CONSTRAINT "customer_reminder_recipients_rule_id_fkey"
  FOREIGN KEY ("rule_id") REFERENCES "customer_reminder_rules"("id") ON DELETE CASCADE ON UPDATE RESTRICT,
  ADD CONSTRAINT "customer_reminder_recipients_customer_id_fkey"
  FOREIGN KEY ("customer_id") REFERENCES "customers"("id") ON DELETE RESTRICT ON UPDATE RESTRICT;

CREATE TABLE "customer_reminder_dispatches" (
  "id" UUID NOT NULL DEFAULT gen_random_uuid(),
  "company_id" UUID NOT NULL,
  "rule_id" UUID NOT NULL,
  "moment_id" UUID NOT NULL,
  "customer_id" UUID NOT NULL,
  "whatsapp_session_id" UUID NOT NULL,
  "source_type" VARCHAR(40) NOT NULL,
  "source_id" UUID NOT NULL,
  "event_date" DATE NOT NULL,
  "scheduled_at" TIMESTAMPTZ(6) NOT NULL,
  "next_attempt_at" TIMESTAMPTZ(6),
  "status" VARCHAR(20) NOT NULL DEFAULT 'PENDING',
  "skip_reason" VARCHAR(80),
  "error_message" TEXT,
  "provider_response" TEXT,
  "attempts" INTEGER NOT NULL DEFAULT 0,
  "sent_at" TIMESTAMPTZ(6),
  "idempotency_key" VARCHAR(180) NOT NULL,
  "created_at" TIMESTAMPTZ(6) NOT NULL DEFAULT CURRENT_TIMESTAMP,
  "updated_at" TIMESTAMPTZ(6) NOT NULL DEFAULT CURRENT_TIMESTAMP,
  CONSTRAINT "customer_reminder_dispatches_pkey" PRIMARY KEY ("id")
);

CREATE UNIQUE INDEX "customer_reminder_dispatches_idempotency_key_key" ON "customer_reminder_dispatches"("idempotency_key");
CREATE INDEX "customer_reminder_dispatches_status_scheduled_at_idx" ON "customer_reminder_dispatches"("status", "scheduled_at");
CREATE INDEX "customer_reminder_dispatches_rule_id_status_idx" ON "customer_reminder_dispatches"("rule_id", "status");
CREATE INDEX "customer_reminder_dispatches_company_id_sent_at_idx" ON "customer_reminder_dispatches"("company_id", "sent_at");

ALTER TABLE "customer_reminder_dispatches"
  ADD CONSTRAINT "customer_reminder_dispatches_company_id_fkey"
  FOREIGN KEY ("company_id") REFERENCES "companies"("id") ON DELETE RESTRICT ON UPDATE RESTRICT,
  ADD CONSTRAINT "customer_reminder_dispatches_rule_id_fkey"
  FOREIGN KEY ("rule_id") REFERENCES "customer_reminder_rules"("id") ON DELETE RESTRICT ON UPDATE RESTRICT,
  ADD CONSTRAINT "customer_reminder_dispatches_moment_id_fkey"
  FOREIGN KEY ("moment_id") REFERENCES "customer_reminder_moments"("id") ON DELETE RESTRICT ON UPDATE RESTRICT,
  ADD CONSTRAINT "customer_reminder_dispatches_customer_id_fkey"
  FOREIGN KEY ("customer_id") REFERENCES "customers"("id") ON DELETE RESTRICT ON UPDATE RESTRICT,
  ADD CONSTRAINT "customer_reminder_dispatches_whatsapp_session_id_fkey"
  FOREIGN KEY ("whatsapp_session_id") REFERENCES "whatsapp_sessions"("id") ON DELETE RESTRICT ON UPDATE RESTRICT;

INSERT INTO permissions (id, module_id, code, name, action)
SELECT gen_random_uuid(), m.id, 'reminders.view', 'Consultar alertas y recordatorios', 'view'
FROM modules m
WHERE m.code = 'commercial'
  AND NOT EXISTS (SELECT 1 FROM permissions p WHERE p.code = 'reminders.view');

INSERT INTO permissions (id, module_id, code, name, action)
SELECT gen_random_uuid(), m.id, 'reminders.manage', 'Administrar alertas y recordatorios', 'manage'
FROM modules m
WHERE m.code = 'commercial'
  AND NOT EXISTS (SELECT 1 FROM permissions p WHERE p.code = 'reminders.manage');

INSERT INTO role_permissions (role_id, permission_id, is_granted)
SELECT r.id, p.id, true
FROM roles r
CROSS JOIN permissions p
WHERE r.code IN ('general_administrator', 'administrator')
  AND p.code IN ('reminders.view', 'reminders.manage')
  AND NOT EXISTS (
    SELECT 1 FROM role_permissions rp
    WHERE rp.role_id = r.id AND rp.permission_id = p.id
  );

INSERT INTO role_permissions (role_id, permission_id, is_granted)
SELECT DISTINCT rp.role_id, p.id, true
FROM role_permissions rp
JOIN permissions existing ON existing.id = rp.permission_id
JOIN permissions p ON p.code = 'reminders.view'
WHERE existing.code = 'customers.view'
  AND rp.is_granted = true
  AND NOT EXISTS (
    SELECT 1 FROM role_permissions current
    WHERE current.role_id = rp.role_id AND current.permission_id = p.id
  );

INSERT INTO role_permissions (role_id, permission_id, is_granted)
SELECT DISTINCT rp.role_id, p.id, true
FROM role_permissions rp
JOIN permissions existing ON existing.id = rp.permission_id
JOIN permissions p ON p.code = 'reminders.manage'
WHERE existing.code = 'customers.manage'
  AND rp.is_granted = true
  AND NOT EXISTS (
    SELECT 1 FROM role_permissions current
    WHERE current.role_id = rp.role_id AND current.permission_id = p.id
  );
