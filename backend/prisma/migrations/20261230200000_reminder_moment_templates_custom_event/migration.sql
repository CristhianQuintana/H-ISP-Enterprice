-- Plantilla independiente por momento de envío y fecha/hora de evento personalizado.
ALTER TABLE "customer_reminder_moments"
  ADD COLUMN "message_body" TEXT;

UPDATE "customer_reminder_moments" AS moment
SET "message_body" = CASE
  WHEN moment."template_context" = 'SAME' THEN COALESCE(rule."template_same_day", rule."message_body")
  WHEN moment."template_context" = 'AFTER' THEN COALESCE(rule."template_after", rule."message_body")
  ELSE COALESCE(rule."template_before", rule."message_body")
END
FROM "customer_reminder_rules" AS rule
WHERE moment."rule_id" = rule."id"
  AND moment."message_body" IS NULL;

ALTER TABLE "customer_reminder_rules"
  ADD COLUMN "custom_event_at" TIMESTAMPTZ(6);
