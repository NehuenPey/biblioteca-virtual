
const prisma = require("./src/config/database");
const { crearNotificacion } = require("./src/services/notificaciones");

async function main() {
  const admin = await prisma.user.findFirst({
    where: {
      role: "ADMIN",
      activo: true,
    },
    select: {
      id: true,
      email: true,
    },
  });

  if (!admin) {
    throw new Error("No se encontró una cuenta ADMIN activa.");
  }

  const notificacion = await crearNotificacion({
    userId: admin.id,
    type: "SYSTEM",
    titulo: "Notificación de prueba",
    mensaje: "Esta notificación se creó para comprobar el sistema de notificaciones de Papiro.",
  });

  console.log("Notificación creada correctamente:");
  console.log({
    id: notificacion.id,
    destinatario: admin.email,
    titulo: notificacion.titulo,
  });
}

main()
  .catch(console.error)
  .finally(() => prisma.$disconnect());
