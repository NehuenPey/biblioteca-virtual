const prisma = require("../config/database");
const { crearNotificacion } = require("./notificaciones");
const recorrerEnLotes = require("../utils/recorrerEnLotes");

const TAMANO_LOTE = 100;

async function notificarVencimientosProximos(ahora) {
  const limite = new Date(ahora.getTime() + 48 * 60 * 60 * 1000);
  await recorrerEnLotes({
    tamanoLote: TAMANO_LOTE,
    obtenerLote: (cursor, take) => prisma.loan.findMany({
      where: {
        estado: "ACTIVE",
        fechaVencimiento: { gte: ahora, lte: limite },
        ...(cursor ? { id: { gt: cursor } } : {}),
      },
      orderBy: { id: "asc" },
      take,
      select: { id: true, userId: true, bookCopy: { select: { book: { select: { titulo: true } } } } },
    }),
    procesarLote: async (prestamos) => {
      const ids = prestamos.map(({ id }) => id);
      const existentes = await prisma.notification.findMany({
        where: {
          type: "LOAN_DUE_SOON",
          entidadTipo: "LOAN",
          entidadId: { in: ids },
        },
        select: { entidadId: true },
      });
      const yaNotificados = new Set(existentes.map(({ entidadId }) => entidadId));
      const nuevos = prestamos
        .filter(({ id }) => !yaNotificados.has(id))
        .map((prestamo) => ({
          userId: prestamo.userId,
          type: "LOAN_DUE_SOON",
          titulo: "Préstamo próximo a vencer",
          mensaje: `Recordá devolver «${prestamo.bookCopy.book.titulo}» dentro de las próximas 48 horas.`,
          entidadTipo: "LOAN",
          entidadId: prestamo.id,
          dedupeKey: `loan:${prestamo.id}:due-soon`,
        }));
      if (!nuevos.length) return;
      try {
        await prisma.notification.createMany({ data: nuevos, skipDuplicates: true });
      } catch (error) {
        console.error("No se pudieron crear las notificaciones de próximos vencimientos:", error);
      }
    },
  });
}

async function actualizarPrestamosVencidos() {
  const ahora = new Date();
  let actualizados = 0;
  await recorrerEnLotes({
    tamanoLote: TAMANO_LOTE,
    obtenerLote: (cursor, take) => prisma.loan.findMany({
      where: {
        estado: "ACTIVE",
        fechaVencimiento: { lt: ahora },
        ...(cursor ? { id: { gt: cursor } } : {}),
      },
      orderBy: { id: "asc" },
      take,
      select: { id: true },
    }),
    procesarItem: async ({ id }) => {
      try {
        const cambioRealizado = await prisma.$transaction(async (tx) => {
          const resultado = await tx.loan.updateMany({
            where: { id, estado: "ACTIVE", fechaVencimiento: { lt: ahora } },
            data: { estado: "OVERDUE" },
          });
          if (resultado.count !== 1) return false;
          const prestamo = await tx.loan.findUnique({
            where: { id },
            select: { id: true, userId: true, bookCopy: { select: { book: { select: { titulo: true } } } } },
          });
          if (!prestamo) return false;
          const notificacionAnterior = await tx.notification.findFirst({
            where: { userId: prestamo.userId, type: "LOAN_OVERDUE", entidadTipo: "LOAN", entidadId: prestamo.id },
            select: { id: true },
          });
          if (!notificacionAnterior) {
            await crearNotificacion({
              userId: prestamo.userId,
              type: "LOAN_OVERDUE",
              titulo: "Préstamo vencido",
              mensaje: `El plazo para devolver «${prestamo.bookCopy.book.titulo}» venció. Por favor, acercate a la biblioteca.`,
              entidadTipo: "LOAN",
              entidadId: prestamo.id,
              dedupeKey: `loan:${prestamo.id}:overdue`,
            }, tx);
          }
          return true;
        });
        if (cambioRealizado) actualizados += 1;
      } catch (error) {
        console.error(`No se pudo procesar el préstamo vencido ${id}:`, error);
      }
    },
  });
  try {
    await notificarVencimientosProximos(ahora);
  } catch (error) {
    console.error("No se pudieron revisar los próximos vencimientos:", error);
  }
  return { count: actualizados };
}

module.exports = actualizarPrestamosVencidos;
