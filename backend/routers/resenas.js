const express = require("express");
const prisma = require("../src/config/database");
const verificarToken = require("../middlewares/verificarToken");
const verificarRol = require("../middlewares/verificarRol");
const { notificarAdministradores } = require("../src/services/notificaciones");

const router = express.Router();

const crearRateLimiter = require("../middlewares/rateLimiter");
const limitarConsultasPublicas = crearRateLimiter({
  windowMs: 60 * 1000,
  max: 120,
  mensaje: "Se alcanzó el límite de consultas. Esperá un minuto e intentá nuevamente.",
});

const incluirUsuario = {
  user: {
    select: {
      nombre: true,
      apellido: true,
    },
  },
};

function validarDatosResena(datos, parcial = false) {
  const errores = {};

  if (!parcial || Object.prototype.hasOwnProperty.call(datos, "calificacion")) {
    if (!Number.isInteger(datos.calificacion) || datos.calificacion < 1 || datos.calificacion > 5) {
      errores.calificacion = "La calificación debe ser un número entero entre 1 y 5.";
    }
  }

  if (!parcial || Object.prototype.hasOwnProperty.call(datos, "comentario")) {
    if (typeof datos.comentario !== "string") {
      errores.comentario = "La reseña debe ser un texto.";
    } else {
      const comentario = datos.comentario.trim();
      if (comentario.length < 10 || comentario.length > 1200) {
        errores.comentario = "La reseña debe tener entre 10 y 1200 caracteres.";
      }
    }
  }

  return errores;
}

// GET /api/resenas/libro/:bookId — reseñas públicas de un libro.
router.get("/libro/:bookId", limitarConsultasPublicas, async (req, res) => {
  try {
    const { bookId } = req.params;
    const libro = await prisma.book.findUnique({
      where: { id: bookId },
      select: { id: true },
    });

    if (!libro) {
      return res.status(404).json({ error: "El libro no existe." });
    }

    const [resenas, resumen] = await Promise.all([
      prisma.review.findMany({
        where: { bookId },
        orderBy: [{ createdAt: "desc" }],
        include: incluirUsuario,
      }),
      prisma.review.aggregate({
        where: { bookId },
        _avg: { calificacion: true },
        _count: { _all: true },
      }),
    ]);

    return res.status(200).json({
      total: resumen._count._all,
      promedio: resumen._avg.calificacion
        ? Number(resumen._avg.calificacion.toFixed(1))
        : 0,
      resenas,
    });
  } catch (error) {
    console.error("Error al obtener reseñas:", error);
    return res.status(500).json({ error: "No se pudieron obtener las reseñas." });
  }
});

// GET /api/resenas/mis-resenas/:bookId — reseña del lector autenticado.
router.get(
  "/mis-resenas/:bookId",
  verificarToken,
  verificarRol("READER"),
  async (req, res) => {
    try {
      const resena = await prisma.review.findUnique({
        where: {
          userId_bookId: {
            userId: req.usuario.id,
            bookId: req.params.bookId,
          },
        },
      });

      return res.status(200).json({ resena });
    } catch (error) {
      console.error("Error al obtener la reseña propia:", error);
      return res.status(500).json({ error: "No se pudo obtener tu reseña." });
    }
  },
);

// POST /api/resenas/:bookId — un lector puede publicar una reseña por libro.
router.post("/:bookId", verificarToken, verificarRol("READER"), async (req, res) => {
  const datos = req.body ?? {};
  const errores = validarDatosResena(datos);

  if (Object.keys(errores).length) {
    return res.status(400).json({ error: Object.values(errores)[0], detalles: errores });
  }

  try {
    const libro = await prisma.book.findUnique({
      where: { id: req.params.bookId },
      select: { id: true },
    });

    if (!libro) {
      return res.status(404).json({ error: "El libro no existe." });
    }

    const resena = await prisma.review.create({
      data: {
        userId: req.usuario.id,
        bookId: libro.id,
        calificacion: datos.calificacion,
        comentario: datos.comentario.trim(),
      },
      include: incluirUsuario,
    });

    try {
      await notificarAdministradores({
        type: "NEW_REVIEW",
        titulo: "Nueva reseña publicada",
        mensaje: `${resena.user.nombre} ${resena.user.apellido} publicó una reseña para un libro.`,
        entidadTipo: "BOOK",
        entidadId: libro.id,
      });
    } catch (error) {
      console.error("No se pudo notificar la nueva reseña:", error);
    }

    return res.status(201).json({
      mensaje: "Tu reseña se publicó correctamente.",
      resena,
    });
  } catch (error) {
    if (error.code === "P2002") {
      return res.status(409).json({ error: "Ya publicaste una reseña para este libro. Podés editarla." });
    }

    console.error("Error al crear reseña:", error);
    return res.status(500).json({ error: "No se pudo publicar la reseña." });
  }
});

// PATCH /api/resenas/:id — el autor puede editar su propia reseña.
router.patch("/:id", verificarToken, verificarRol("READER"), async (req, res) => {
  const datos = req.body ?? {};
  const camposPermitidos = ["calificacion", "comentario"];
  const datosActualizacion = {};

  for (const campo of camposPermitidos) {
    if (Object.prototype.hasOwnProperty.call(datos, campo)) {
      datosActualizacion[campo] = datos[campo];
    }
  }

  if (!Object.keys(datosActualizacion).length) {
    return res.status(400).json({ error: "Debés enviar una calificación o un comentario para actualizar." });
  }

  const errores = validarDatosResena(datosActualizacion, true);
  if (Object.keys(errores).length) {
    return res.status(400).json({ error: Object.values(errores)[0], detalles: errores });
  }

  if (typeof datosActualizacion.comentario === "string") {
    datosActualizacion.comentario = datosActualizacion.comentario.trim();
  }

  try {
    const actualizacion = await prisma.review.updateMany({
      where: {
        id: req.params.id,
        userId: req.usuario.id,
      },
      data: datosActualizacion,
    });

    if (actualizacion.count !== 1) {
      const existe = await prisma.review.findUnique({
        where: { id: req.params.id },
        select: { id: true },
      });
      return res.status(existe ? 403 : 404).json({
        error: existe ? "Solo podés editar tus propias reseñas." : "La reseña no existe.",
      });
    }

    const resena = await prisma.review.findUnique({
      where: { id: req.params.id },
      include: incluirUsuario,
    });

    return res.status(200).json({ mensaje: "Tu reseña se actualizó correctamente.", resena });
  } catch (error) {
    console.error("Error al actualizar reseña:", error);
    return res.status(500).json({ error: "No se pudo actualizar la reseña." });
  }
});

// DELETE /api/resenas/:id — el autor elimina la suya; ADMIN puede moderar cualquiera.
router.delete("/:id", verificarToken, async (req, res) => {
  if (!["READER", "ADMIN"].includes(req.usuario.role)) {
    return res.status(403).json({ error: "No tenés permisos para eliminar reseñas." });
  }

  try {
    const where = req.usuario.role === "ADMIN"
      ? { id: req.params.id }
      : { id: req.params.id, userId: req.usuario.id };

    const resultado = await prisma.review.deleteMany({ where });

    if (resultado.count !== 1) {
      const existe = await prisma.review.findUnique({
        where: { id: req.params.id },
        select: { id: true },
      });
      return res.status(existe ? 403 : 404).json({
        error: existe ? "Solo podés eliminar tus propias reseñas." : "La reseña no existe.",
      });
    }

    return res.status(200).json({ mensaje: "La reseña se eliminó correctamente." });
  } catch (error) {
    console.error("Error al eliminar reseña:", error);
    return res.status(500).json({ error: "No se pudo eliminar la reseña." });
  }
});

module.exports = router;
