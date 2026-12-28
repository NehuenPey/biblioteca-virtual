const prisma = require("../config/database");

// Crea una notificación para un usuario. La validación de destinatario y
// contenido queda centralizada para reutilizar el servicio desde otros módulos.
async function crearNotificacion({
  userId,
  type = "SYSTEM",
  titulo,
  mensaje,
  entidadTipo = null,
  entidadId = null,
}) {
  if (!userId || typeof titulo !== "string" || !titulo.trim() ||
      typeof mensaje !== "string" || !mensaje.trim()) {
    throw new Error("DATOS_NOTIFICACION_INVALIDOS");
  }

  return prisma.notification.create({
    data: {
      userId,
      type,
      titulo: titulo.trim(),
      mensaje: mensaje.trim(),
      entidadTipo,
      entidadId,
    },
  });
}

// Envía una misma notificación a todas las cuentas ADMIN activas.
async function notificarAdministradores({
  type = "SYSTEM",
  titulo,
  mensaje,
  entidadTipo = null,
  entidadId = null,
}) {
  if (typeof titulo !== "string" || !titulo.trim() ||
      typeof mensaje !== "string" || !mensaje.trim()) {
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
