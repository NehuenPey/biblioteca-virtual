
const prisma = require("../config/database");
const { crearNotificacion } = require("./notificaciones");

async function notificarVencimientosProximos(ahora) {
  const limite = new Date(ahora.getTime() + 48 * 60 * 60 * 1000);
  const proximos = await prisma.loan.findMany({
    where: {
      estado: "ACTIVE",
      fechaVencimiento: { gte: ahora, lte: limite },
    },
    include: {
      bookCopy: { include: { book: { select: { titulo: true } } } },
    },
  });

  for (const prestamo of proximos) {
    const existente = await prisma.notification.findFirst({
      where: {
        userId: prestamo.userId,
        type: "LOAN_DUE_SOON",
        entidadTipo: "LOAN",
        entidadId: prestamo.id,
      },
      select: { id: true },
    });
    if (existente) continue;

    try {
      await crearNotificacion({
        userId: prestamo.userId,
        type: "LOAN_DUE_SOON",
        titulo: "Préstamo próximo a vencer",
        mensaje: `Recordá devolver «${prestamo.bookCopy.book.titulo}» dentro de las próximas 48 horas.`,
        entidadTipo: "LOAN",
        entidadId: prestamo.id,
      });
    } catch (error) {
      console.error("No se pudo notificar el próximo vencimiento:", error);
    }
  }
}

async function actualizarPrestamosVencidos() {
  const ahora = new Date();
  const vencidos = await prisma.loan.findMany({
    where: {
      estado: "ACTIVE",
      fechaVencimiento: { lt: ahora },
    },
    include: {
      bookCopy: { include: { book: { select: { titulo: true } } } },
    },
  });

  let actualizados = 0;
  if (vencidos.length) {
    const resultado = await prisma.loan.updateMany({
      where: {
        id: { in: vencidos.map((prestamo) => prestamo.id) },
        estado: "ACTIVE",
        fechaVencimiento: { lt: ahora },
      },
      data: { estado: "OVERDUE" },
    });
    actualizados = resultado.count;

    for (const prestamo of vencidos) {
      try {
        await crearNotificacion({
          userId: prestamo.userId,
          type: "LOAN_OVERDUE",
          titulo: "Préstamo vencido",
          mensaje: `El plazo para devolver «${prestamo.bookCopy.book.titulo}» venció. Por favor, acercate a la biblioteca.`,
          entidadTipo: "LOAN",
          entidadId: prestamo.id,
        });
      } catch (error) {
        console.error("No se pudo notificar el préstamo vencido:", error);
      }
    }
  }

  try {
    await notificarVencimientosProximos(ahora);
  } catch (error) {
    console.error("No se pudieron revisar los próximos vencimientos:", error);
  }

  return { count: actualizados };
}

module.exports = actualizarPrestamosVencidos;
