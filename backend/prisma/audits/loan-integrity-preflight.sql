-- Auditoría de solo lectura previa a 20261231110000_harden_loan_integrity.
-- Ejecutar en la base de datos objetivo (por ejemplo, desde pgAdmin Query Tool).
-- No modifica ni elimina registros.

-- 1. Ejemplares con más de un préstamo abierto.
SELECT
  l."bookCopyId",
  bc."codigoInventario",
  COUNT(*) AS "prestamosAbiertos",
  ARRAY_AGG(l."id" ORDER BY l."fechaSolicitud") AS "loanIds",
  ARRAY_AGG(l."estado"::TEXT ORDER BY l."fechaSolicitud") AS "estados"
FROM "Loan" l
JOIN "BookCopy" bc ON bc."id" = l."bookCopyId"
WHERE l."estado" IN ('PENDING', 'APPROVED', 'ACTIVE', 'OVERDUE')
GROUP BY l."bookCopyId", bc."codigoInventario"
HAVING COUNT(*) > 1
ORDER BY bc."codigoInventario";

-- 2. Fechas de vencimiento anteriores a la fecha de entrega.
SELECT
  "id", "bookCopyId", "estado", "fechaPrestamo", "fechaVencimiento"
FROM "Loan"
WHERE "fechaPrestamo" IS NOT NULL
  AND "fechaVencimiento" IS NOT NULL
  AND "fechaVencimiento" < "fechaPrestamo"
ORDER BY "fechaPrestamo";

-- 3. Devoluciones sin entrega previa o con fecha anterior a la entrega.
SELECT
  "id", "bookCopyId", "estado", "fechaPrestamo", "fechaDevolucion"
FROM "Loan"
WHERE "fechaDevolucion" IS NOT NULL
  AND (
    "fechaPrestamo" IS NULL
    OR "fechaDevolucion" < "fechaPrestamo"
  )
ORDER BY "fechaDevolucion";

-- 4. Préstamos RETURNED sin fechas obligatorias.
SELECT
  "id", "bookCopyId", "estado", "fechaPrestamo", "fechaDevolucion"
FROM "Loan"
WHERE "estado" = 'RETURNED'
  AND (
    "fechaPrestamo" IS NULL
    OR "fechaDevolucion" IS NULL
  )
ORDER BY "fechaSolicitud";
