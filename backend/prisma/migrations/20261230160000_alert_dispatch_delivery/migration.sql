-- Distingue la aceptación de Baileys de la entrega y lectura en el dispositivo.
ALTER TABLE "customer_reminder_dispatches"
  ADD COLUMN "delivery_status" VARCHAR(20),
  ADD COLUMN "delivered_at" TIMESTAMPTZ(6),
  ADD COLUMN "read_at" TIMESTAMPTZ(6);

CREATE INDEX "customer_reminder_dispatches_provider_response_idx"
  ON "customer_reminder_dispatches"("provider_response");
