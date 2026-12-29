const prisma = require("../config/database");

// Crea una notificación. Se puede inyectar un cliente transaccional de Prisma
// para mantener el cambio de estado y su aviso dentro de una misma transacción.
async function crearNotificacion(
  {
    userId,
    type = "SYSTEM",
    titulo,
    mensaje,
    entidadTipo = null,
    entidadId = null,
    dedupeKey = null,
  },
  client = prisma,
) {
  if (
    !userId ||
    typeof titulo !== "string" ||
    !titulo.trim() ||
    typeof mensaje !== "string" ||
    !mensaje.trim()
  ) {
    throw new Error("DATOS_NOTIFICACION_INVALIDOS");
  }

  try {
    return await client.notification.create({
      data: {
        userId,
        type,
        titulo: titulo.trim(),
        mensaje: mensaje.trim(),
        entidadTipo,
        entidadId,
        dedupeKey,
      },
    });
  } catch (error) {
    // Una clave única convierte los reintentos y ejecuciones concurrentes
    // en operaciones idempotentes sin ocultar otros errores de persistencia.
    if (dedupeKey && error.code === "P2002") return null;
    throw error;
  }
}

// Envía una misma notificación a todas las cuentas ADMIN activas.
async function notificarAdministradores({
  type = "SYSTEM",
  titulo,
  mensaje,
  entidadTipo = null,
  entidadId = null,
}) {
  if (
    typeof titulo !== "string" ||
    !titulo.trim() ||
    typeof mensaje !== "string" ||
    !mensaje.trim()
  ) {
    throw new Error("DATOS_NOTIFICACION_INVALIDOS");
  }

  const administradores = await prisma.user.findMany({
    where: { role: "ADMIN", activo: true },
    select: { id: true },
  });

  if (!administradores.length) return { count: 0 };

  return prisma.notification.createMany({
    data: administradores.map(({ id }) => ({
      userId: id,
      type,
      titulo: titulo.trim(),
      mensaje: mensaje.trim(),
      entidadTipo,
      entidadId,
    })),
  });
}

module.exports = {
  crearNotificacion,
  notificarAdministradores,
};
