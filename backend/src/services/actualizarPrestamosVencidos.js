const prisma = require("../config/database");

async function actualizarPrestamosVencidos() {
  const ahora = new Date();

  return prisma.loan.updateMany({
    where: {
      estado: "ACTIVE",
      fechaVencimiento: {
        lt: ahora,
      },
    },
    data: {
      estado: "OVERDUE",
    },
  });
}

module.exports = actualizarPrestamosVencidos;
