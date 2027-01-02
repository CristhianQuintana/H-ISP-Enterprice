-- Fechas de inicio y fin para vínculos laborales temporales.
ALTER TABLE "employees"
  ADD COLUMN "temporary_start_date" DATE,
  ADD COLUMN "temporary_end_date" DATE;
