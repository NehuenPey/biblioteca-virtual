const prisma = require("../config/database");
const { crearNotificacion } = require("./notificaciones");

async function notificarVencimientosProximos(ahora) {
  const limite = new Date(ahora.getTime() + 48 * 60 * 60 * 1000);
  const proximos = await prisma.loan.findMany({
    where: {
      estado: "ACTIVE",
      fechaVencimiento: { gte: ahora, lte: limite },
    },
    select: {
      id: true,
      userId: true,
      bookCopy: {
        select: { book: { select: { titulo: true } } },
      },
    },
  });

  if (!proximos.length) return;

  // Conserva compatibilidad con avisos creados antes de incorporar dedupeKey.
  const existentes = await prisma.notification.findMany({
    where: {
      type: "LOAN_DUE_SOON",
      entidadTipo: "LOAN",
      entidadId: { in: proximos.map(({ id }) => id) },
    },
    select: { entidadId: true },
  });
  const yaNotificados = new Set(existentes.map(({ entidadId }) => entidadId));

  for (const prestamo of proximos) {
    if (yaNotificados.has(prestamo.id)) continue;

    try {
      await crearNotificacion({
        userId: prestamo.userId,
        type: "LOAN_DUE_SOON",
        titulo: "Préstamo próximo a vencer",
        mensaje: `Recordá devolver «${prestamo.bookCopy.book.titulo}» dentro de las próximas 48 horas.`,
        entidadTipo: "LOAN",
        entidadId: prestamo.id,
        dedupeKey: `loan:${prestamo.id}:due-soon`,
      });
    } catch (error) {
      console.error("No se pudo notificar el próximo vencimiento:", error);
    }
  }
}

async function actualizarPrestamosVencidos() {
  const ahora = new Date();
  const candidatos = await prisma.loan.findMany({
    where: {
      estado: "ACTIVE",
      fechaVencimiento: { lt: ahora },
    },
    select: { id: true },
  });

  let actualizados = 0;

  // Cada transición y su notificación se confirman juntas. El updateMany
  // condicional asegura que solo una ejecución procese cada préstamo.
  for (const { id } of candidatos) {
    try {
      const cambioRealizado = await prisma.$transaction(async (tx) => {
        const resultado = await tx.loan.updateMany({
          where: {
            id,
            estado: "ACTIVE",
            fechaVencimiento: { lt: ahora },
          },
          data: { estado: "OVERDUE" },
        });

        if (resultado.count !== 1) return false;

        const prestamo = await tx.loan.findUnique({
          where: { id },
          select: {
            id: true,
            userId: true,
            bookCopy: {
              select: { book: { select: { titulo: true } } },
            },
          },
        });

        if (!prestamo) return false;

        // Evita duplicar avisos antiguos que todavía no tenían clave única.
        const notificacionAnterior = await tx.notification.findFirst({
          where: {
            userId: prestamo.userId,
            type: "LOAN_OVERDUE",
            entidadTipo: "LOAN",
            entidadId: prestamo.id,
          },
          select: { id: true },
        });

        if (!notificacionAnterior) {
          await crearNotificacion(
            {
              userId: prestamo.userId,
              type: "LOAN_OVERDUE",
              titulo: "Préstamo vencido",
              mensaje: `El plazo para devolver «${prestamo.bookCopy.book.titulo}» venció. Por favor, acercate a la biblioteca.`,
              entidadTipo: "LOAN",
              entidadId: prestamo.id,
              dedupeKey: `loan:${prestamo.id}:overdue`,
            },
            tx,
          );
        }

        return true;
      });

      if (cambioRealizado) actualizados += 1;
    } catch (error) {
      console.error(`No se pudo procesar el préstamo vencido ${id}:`, error);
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
