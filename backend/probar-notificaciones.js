const prisma = require("./src/config/database");
const { crearNotificacion } = require("./src/services/notificaciones");

async function main() {
  const resultado = await prisma.$transaction(async (tx) => {
    const admin = await tx.user.findFirst({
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

    const notificacion = await crearNotificacion(
      {
        userId: admin.id,
        type: "SYSTEM",
        titulo: "Notificación de prueba",
        mensaje: "Esta notificación se creó para comprobar el sistema de notificaciones de Papiro.",
      },
      tx,
    );

    if (!notificacion) {
      throw new Error("No se pudo crear la notificación de prueba.");
    }

    await tx.notification.delete({
      where: { id: notificacion.id },
    });

    return {
      destinatario: admin.email,
      titulo: notificacion.titulo,
    };
  });

  console.log("Prueba de creación de notificación correcta; no se conservaron datos.");
  console.log(resultado);
}

main()
  .catch((error) => {
    console.error("Falló la prueba de notificaciones:", error);
    process.exitCode = 1;
  })
  .finally(async () => {
    await prisma.$disconnect();
  });
