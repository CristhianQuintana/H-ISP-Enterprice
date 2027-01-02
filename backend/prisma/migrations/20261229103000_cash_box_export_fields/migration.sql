-- Tipo de solicitud y observaciones del requerimiento exportado.
-- El registro conserva correlativo, auditoría y gastos ya incluidos; no administra una caja chica.

ALTER TABLE "cash_box_requests" ADD COLUMN "request_type" VARCHAR(20) NOT NULL DEFAULT 'REPLENISHMENT';
ALTER TABLE "cash_box_requests" ADD COLUMN "observations" TEXT;
