const express = require("express");
const prisma = require("../src/config/database");
const verificarToken = require("../middlewares/verificarToken");

const router = express.Router();

router.use(verificarToken);

// GET /api/notificaciones — lista paginada y contador de avisos no leídos.
router.get("/", async (req, res) => {
  try {
    const leerParametro = (valor, predeterminado) => {
      if (valor === undefined) return predeterminado;
      if (typeof valor !== "string" || !/^[1-9][0-9]*$/.test(valor)) return null;
      const numero = Number(valor);
      return Number.isSafeInteger(numero) ? numero : null;
    };
    const pagina = leerParametro(req.query.pagina, 1);
    const limite = leerParametro(req.query.limite, 10);
    if (pagina === null || limite === null || limite > 50) {
      return res.status(400).json({ error: "Los parámetros de paginación no son válidos. Usá pagina >= 1 y limite entre 1 y 50." });
    }
    const where = { userId: req.usuario.id };

    const [notificaciones, total, noLeidas] = await Promise.all([
      prisma.notification.findMany({
        where,
        orderBy: [{ createdAt: "desc" }, { id: "desc" }],
        skip: (pagina - 1) * limite,
        take: limite,
        select: {
          id: true,
          type: true,
          titulo: true,
          mensaje: true,
          entidadTipo: true,
          entidadId: true,
          readAt: true,
          createdAt: true,
        },
      }),
      prisma.notification.count({ where }),
      prisma.notification.count({ where: { userId: req.usuario.id, readAt: null } }),
    ]);

    return res.status(200).json({
      notificaciones,
      paginacion: {
        pagina,
        limite,
        total,
        totalPaginas: Math.max(1, Math.ceil(total / limite)),
      },
      noLeidas,
    });
  } catch (error) {
    console.error("Error al consultar notificaciones:", error);
    return res.status(500).json({ error: "No se pudieron obtener las notificaciones." });
  }
});

// GET /api/notificaciones/no-leidas — contador para la campana.
router.get("/no-leidas", async (req, res) => {
  try {
    const total = await prisma.notification.count({
      where: { userId: req.usuario.id, readAt: null },
    });
    return res.status(200).json({ noLeidas: total });
  } catch (error) {
    console.error("Error al contar notificaciones no leídas:", error);
    return res.status(500).json({ error: "No se pudo consultar el contador." });
  }
});

// PATCH /api/notificaciones/leer-todas — marca como leídas las propias.
router.patch("/leer-todas", async (req, res) => {
  try {
    const resultado = await prisma.notification.updateMany({
      where: { userId: req.usuario.id, readAt: null },
      data: { readAt: new Date() },
    });
    return res.status(200).json({
      mensaje: "Las notificaciones se marcaron como leídas.",
      actualizadas: resultado.count,
    });
  } catch (error) {
    console.error("Error al marcar notificaciones:", error);
    return res.status(500).json({ error: "No se pudieron actualizar las notificaciones." });
  }
});

// PATCH /api/notificaciones/:id/leer — solo permite modificar avisos propios.
router.patch("/:id/leer", async (req, res) => {
  try {
    const resultado = await prisma.notification.updateMany({
      where: {
        id: req.params.id,
        userId: req.usuario.id,
        readAt: null,
      },
      data: { readAt: new Date() },
    });

    if (resultado.count === 0) {
      const existente = await prisma.notification.findFirst({
        where: { id: req.params.id, userId: req.usuario.id },
        select: { id: true, readAt: true },
      });

      if (!existente) {
        return res.status(404).json({ error: "La notificación no existe." });
      }

      return res.status(200).json({
        mensaje: "La notificación ya estaba marcada como leída.",
        notificacion: existente,
      });
    }

    const notificacion = await prisma.notification.findFirst({
      where: { id: req.params.id, userId: req.usuario.id },
      select: { id: true, readAt: true },
    });

    return res.status(200).json({
      mensaje: "La notificación se marcó como leída.",
      notificacion,
    });
  } catch (error) {
    console.error("Error al marcar notificación:", error);
    return res.status(500).json({ error: "No se pudo actualizar la notificación." });
  }
});

module.exports = router;
