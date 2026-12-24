CREATE UNIQUE INDEX "Loan_bookCopyId_open_unique"
ON "Loan" ("bookCopyId")
WHERE "estado" IN (
    'PENDING',
    'APPROVED',
    'ACTIVE',
    'OVERDUE'
);