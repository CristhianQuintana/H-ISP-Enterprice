-- Conserva la trazabilidad de envíos al editar o reemplazar momentos de una regla.
ALTER TABLE "customer_reminder_dispatches" DROP CONSTRAINT "customer_reminder_dispatches_moment_id_fkey";
ALTER TABLE "customer_reminder_dispatches" ALTER COLUMN "moment_id" DROP NOT NULL;
ALTER TABLE "customer_reminder_dispatches"
  ADD CONSTRAINT "customer_reminder_dispatches_moment_id_fkey"
  FOREIGN KEY ("moment_id") REFERENCES "customer_reminder_moments"("id") ON DELETE SET NULL ON UPDATE RESTRICT;
