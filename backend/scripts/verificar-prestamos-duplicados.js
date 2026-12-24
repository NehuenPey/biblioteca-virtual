
require("dotenv").config();

const { PrismaClient } = require("@prisma/client");

const prisma = new PrismaClient();

async function main() {
  const duplicados = await prisma.$queryRaw`
    SELECT
      "bookCopyId",
      COUNT(*)::int AS cantidad,
      ARRAY_AGG("id") AS prestamos,
      ARRAY_AGG("estado"::text) AS estados
    FROM "Loan"
    WHERE "estado" IN (
      'PENDING',
      'APPROVED',
      'ACTIVE',
      'OVERDUE'
    )
    GROUP BY "bookCopyId"
    HAVING COUNT(*) > 1
  `;

  console.log(
    "Préstamos abiertos duplicados:",
    JSON.stringify(duplicados, null, 2)
  );
}

main()
  .catch(console.error)
  .finally(() => prisma.$disconnect());
