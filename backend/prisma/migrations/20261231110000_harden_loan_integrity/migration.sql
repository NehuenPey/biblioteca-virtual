-- Refuerza la integridad de los préstamos sin eliminar ni modificar registros.
-- La migración se detiene antes de crear restricciones si encuentra datos incompatibles.
-- Una fecha de vencimiento anterior a la entrega es válida: representa una devolución tardía.

DO $$
DECLARE
  duplicados TEXT;
  devoluciones_invalidas TEXT;
BEGIN
  SELECT string_agg(
    format('%s (%s préstamos abiertos)', "bookCopyId", cantidad),
    ', '
  )
  INTO duplicados
  FROM (
    SELECT "bookCopyId", COUNT(*) AS cantidad
    FROM "Loan"
    WHERE "estado" IN ('PENDING', 'APPROVED', 'ACTIVE', 'OVERDUE')
    GROUP BY "bookCopyId"
    HAVING COUNT(*) > 1
  ) AS conflictos;

  IF duplicados IS NOT NULL THEN
    RAISE EXCEPTION
      'No se puede crear el índice de préstamos abiertos: hay ejemplares duplicados: %',
      duplicados;
  END IF;

  SELECT string_agg("id", ', ')
  INTO devoluciones_invalidas
  FROM "Loan"
  WHERE
    ("fechaDevolucion" IS NOT NULL AND (
      "fechaPrestamo" IS NULL OR
      "fechaDevolucion" < "fechaPrestamo"
    ))
    OR
    ("estado" = 'RETURNED' AND (
      "fechaPrestamo" IS NULL OR
      "fechaDevolucion" IS NULL
    ));

  IF devoluciones_invalidas IS NOT NULL THEN
    RAISE EXCEPTION
      'No se pueden aplicar las restricciones: fechas/estado de devolución inconsistentes en préstamos: %',
      devoluciones_invalidas;
  END IF;
END $$;

-- Un ejemplar solo puede tener un préstamo abierto simultáneamente.
-- Los préstamos rechazados, cancelados y devueltos quedan fuera del índice.
CREATE UNIQUE INDEX IF NOT EXISTS "Loan_bookCopyId_open_unique"
ON "Loan" ("bookCopyId")
WHERE "estado" IN ('PENDING', 'APPROVED', 'ACTIVE', 'OVERDUE');

-- La devolución debe ocurrir en la fecha de entrega o después.
-- No se restringe fechaVencimiento frente a fechaPrestamo:
-- una devolución posterior al vencimiento es un caso válido.
ALTER TABLE "Loan"
  ADD CONSTRAINT "Loan_fechaDevolucion_after_fechaPrestamo_check"
  CHECK (
    "fechaDevolucion" IS NULL OR (
      "fechaPrestamo" IS NOT NULL AND
      "fechaDevolucion" >= "fechaPrestamo"
    )
  );

ALTER TABLE "Loan"
  ADD CONSTRAINT "Loan_returned_requires_dates_check"
  CHECK (
    "estado" <> 'RETURNED' OR (
      "fechaPrestamo" IS NOT NULL AND
      "fechaDevolucion" IS NOT NULL
    )
  );
