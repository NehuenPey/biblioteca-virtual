-- Optimiza las búsquedas de préstamos activos por fecha de vencimiento.
-- La clave id permite paginar por cursor de forma estable en el proceso de vencimientos.
CREATE INDEX IF NOT EXISTS "Loan_estado_fechaVencimiento_id_idx"
ON "Loan" ("estado", "fechaVencimiento", "id");
