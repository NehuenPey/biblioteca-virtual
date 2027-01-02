const express = require("express");
const prisma = require("../src/config/database");
const verificarToken = require("../middlewares/verificarToken");
const verificarRol = require("../middlewares/verificarRol");

const router = express.Router();

const crearRateLimiter = require("../middlewares/rateLimiter");
const limitarConsultasPublicas = crearRateLimiter({
  windowMs: 60 * 1000,
  max: 120,
  mensaje: "Se alcanzó el límite de consultas. Esperá un minuto e intentá nuevamente.",
});

const ESTADOS_PERMITIDOS = ["AVAILABLE", "MAINTENANCE", "RETIRED"];
const ESTADOS_CON_PRESTAMO = ["PENDING", "APPROVED", "ACTIVE", "OVERDUE"];

// POST /api/libros/:id/ejemplares
// Registra un nuevo ejemplar para un libro.
router.post(
  "/libros/:id/ejemplares",
  verificarToken,
  verificarRol("ADMIN"),
  async (req, res) => {
    const { id: bookId } = req.params;
    const { codigoInventario, estado = "AVAILABLE" } = req.body ?? {};

    // Validar código de inventario.
    if (typeof codigoInventario !== "string" || !codigoInventario.trim()) {
      return res.status(400).json({
        error: "El código de inventario es obligatorio.",
      });
    }

    // No se permite crear ejemplares LOANED sin un préstamo asociado.
    if (!ESTADOS_PERMITIDOS.includes(estado)) {
      return res.status(400).json({
        error: "El estado inicial no es válido.",
      });
    }

    try {
      // Verificar que el libro exista.
      const libro = await prisma.book.findUnique({
        where: { id: bookId },
        select: { id: true },
      });

      if (!libro) {
        return res.status(404).json({
          error: "Libro no encontrado.",
        });
      }

      // Crear el ejemplar.
      const ejemplar = await prisma.bookCopy.create({
        data: {
          bookId,
          codigoInventario: codigoInventario.trim(),
          estado,
        },
        select: {
          id: true,
          bookId: true,
          codigoInventario: true,
          estado: true,
          createdAt: true,
          updatedAt: true,
        },
      });

      return res.status(201).json(ejemplar);
    } catch (error) {
      // Código de inventario duplicado.
      if (error.code === "P2002") {
        return res.status(409).json({
          error: "Ya existe un ejemplar con ese código de inventario.",
        });
      }

      throw error;
    }
  },
);

// PUT /api/libros/:id/stock
// Ajusta el total de ejemplares activos sin alterar ejemplares prestados ni su historial.
router.put(
  "/libros/:id/stock",
  verificarToken,
  verificarRol("ADMIN"),
  async (req, res) => {
    const { id: bookId } = req.params;
    const { cantidad } = req.body ?? {};
    if (!Number.isInteger(cantidad) || cantidad < 0 || cantidad > 5000) {
      return res.status(400).json({ error: "La cantidad debe ser un entero entre 0 y 5000." });
    }
    try {
      const resultado = await prisma.$transaction(async (tx) => {
        const libro = await tx.book.findUnique({ where: { id: bookId }, select: { id: true } });
        if (!libro) throw new Error("LIBRO_NO_EXISTE");
        const copias = await tx.bookCopy.findMany({
          where: { bookId, estado: { not: "RETIRED" } },
          select: {
            id: true, estado: true, codigoInventario: true,
            loans: { where: { estado: { in: ESTADOS_CON_PRESTAMO } }, select: { id: true, estado: true } },
          },
          orderBy: { createdAt: "desc" },
        });
        const totalActual = copias.length;
        if (cantidad === totalActual) return { total: totalActual, agregados: 0, retirados: 0 };
        if (cantidad > totalActual) {
          const faltan = cantidad - totalActual;
          const existentes = await tx.bookCopy.count({ where: { bookId } });
          await tx.bookCopy.createMany({
            data: Array.from({ length: faltan }, (_, index) => ({
              bookId,
              codigoInventario: `PAP-${bookId}-${String(existentes + index + 1).padStart(4, "0")}`,
              estado: "AVAILABLE",
            })),
          });
          return { total: cantidad, agregados: faltan, retirados: 0 };
        }
        const disponibles = copias.filter((copia) => copia.estado === "AVAILABLE" && copia.loans.length === 0);
        const retirar = totalActual - cantidad;
        if (disponibles.length < retirar) throw new Error("STOCK_NO_REDUCIBLE");
        const ids = disponibles.slice(0, retirar).map((copia) => copia.id);
        const actualizacion = await tx.bookCopy.updateMany({
          where: { id: { in: ids }, estado: "AVAILABLE" },
          data: { estado: "RETIRED" },
        });
        if (actualizacion.count !== retirar) throw new Error("INVENTARIO_CAMBIO");
        return { total: cantidad, agregados: 0, retirados: retirar };
      }, { isolationLevel: "Serializable" });
      return res.json({ mensaje: "Stock actualizado correctamente.", ...resultado });
    } catch (error) {
      if (error.message === "LIBRO_NO_EXISTE") return res.status(404).json({ error: "Libro no encontrado." });
      if (error.message === "STOCK_NO_REDUCIBLE") return res.status(409).json({ error: "No se puede reducir el stock: la cantidad solicitada dejaría fuera ejemplares prestados, reservados o en mantenimiento." });
      if (error.message === "INVENTARIO_CAMBIO") return res.status(409).json({ error: "El inventario cambió durante la operación. Actualizá e intentá nuevamente." });
      if (error.code === "P2034") return res.status(409).json({ error: "El inventario cambió durante la operación. Actualizá e intentá nuevamente." });
      if (error.code === "P2002") return res.status(409).json({ error: "Se produjo una colisión de códigos de inventario. Actualizá e intentá nuevamente." });
      console.error("Error al ajustar stock:", error);
      return res.status(500).json({ error: "No se pudo actualizar el stock." });
    }
  },
);

// GET /api/libros/:id/ejemplares
// Obtiene todos los ejemplares asociados a un libro.
router.get("/libros/:id/ejemplares", limitarConsultasPublicas, async (req, res) => {
  const { id: bookId } = req.params;

  // Verificar que el libro exista.
  const libro = await prisma.book.findUnique({
    where: { id: bookId },
    select: { id: true },
  });

  if (!libro) {
    return res.status(404).json({
      error: "Libro no encontrado.",
    });
  }

  // Buscar los ejemplares del libro.
  const ejemplares = await prisma.bookCopy.findMany({
    where: { bookId },
    select: {
      id: true,
      bookId: true,
      codigoInventario: true,
      estado: true,
      createdAt: true,
      updatedAt: true,
      loans: {
        where: {
          estado: {
            in: ESTADOS_CON_PRESTAMO,
          },
        },
        select: {
          id: true,
          estado: true,
        },
      },
    },
    orderBy: {
      createdAt: "asc",
    },
  });

  const ejemplaresFormateados = ejemplares.map(({ loans, ...ejemplar }) => ({
    ...ejemplar,
    disponible: ejemplar.estado === "AVAILABLE" && loans.length === 0,
    prestamoAbierto: loans.length > 0,
    estadoPrestamoAbierto: loans[0]?.estado ?? null,
  }));

  const stockDisponible = ejemplaresFormateados.filter((item) => item.disponible).length;
  const stockReservado = ejemplaresFormateados.filter((item) =>
    item.estado === "AVAILABLE" && ["PENDING", "APPROVED"].includes(item.estadoPrestamoAbierto),
  ).length;
  const stockPrestado = ejemplaresFormateados.filter((item) =>
    item.estado === "LOANED" || ["ACTIVE", "OVERDUE"].includes(item.estadoPrestamoAbierto),
  ).length;
  const stockMantenimiento = ejemplaresFormateados.filter((item) => item.estado === "MAINTENANCE").length;
  const stockTotal = ejemplaresFormateados.filter((item) => item.estado !== "RETIRED").length;
  return res.json({
    libroId: bookId,
    total: stockTotal,
    ejemplaresRegistrados: ejemplaresFormateados.length,
    stockTotal,
    stockDisponible,
    stockReservado,
    stockPrestado,
    stockMantenimiento,
    ejemplares: ejemplaresFormateados,
  });
});

// PATCH /api/ejemplares/:id/estado
// Actualiza el estado de un ejemplar respetando sus préstamos.
router.patch(
  "/ejemplares/:id/estado",
  verificarToken,
  verificarRol("ADMIN"),
  async (req, res) => {
    const { id } = req.params;
    const { estado } = req.body ?? {};
    const estadosPermitidos = ["AVAILABLE", "LOANED", "MAINTENANCE", "RETIRED"];

    if (!estadosPermitidos.includes(estado)) {
      return res.status(400).json({
        error: "El estado proporcionado no es válido.",
      });
    }

    try {
      const ejemplarActualizado = await prisma.$transaction(
        async (tx) => {
          const ejemplar = await tx.bookCopy.findUnique({
            where: { id },
            include: {
              loans: {
                where: {
                  estado: {
                    in: ESTADOS_CON_PRESTAMO,
                  },
                },
                select: {
                  id: true,
                  estado: true,
                },
              },
            },
          });

          if (!ejemplar) {
            throw new Error("EJEMPLAR_NO_EXISTE");
          }

          if (ejemplar.estado === "RETIRED" && estado !== "RETIRED") {
            throw new Error("EJEMPLAR_RETIRADO");
          }

          const prestamosActivos = ejemplar.loans.filter((prestamo) =>
            ["ACTIVE", "OVERDUE"].includes(prestamo.estado),
          );

          const tieneSolicitudPendienteAprobada = ejemplar.loans.some((prestamo) =>
            ["PENDING", "APPROVED"].includes(prestamo.estado),
          );

          if (
            estado === "LOANED" &&
            (prestamosActivos.length !== 1 || tieneSolicitudPendienteAprobada)
          ) {
            throw new Error("ESTADO_LOANED_INVALIDO");
          }

          if (estado !== "LOANED" && ejemplar.loans.length > 0) {
            throw new Error("EJEMPLAR_CON_PRESTAMOS_ABIERTOS");
          }

          const actualizado = await tx.bookCopy.updateMany({
            where: {
              id,
              estado: ejemplar.estado,
            },
            data: { estado },
          });

          if (actualizado.count !== 1) {
            throw new Error("EJEMPLAR_MODIFICADO");
          }

          return tx.bookCopy.findUnique({
            where: { id },
            select: {
              id: true,
              bookId: true,
              codigoInventario: true,
              estado: true,
              createdAt: true,
              updatedAt: true,
            },
          });
        },
        {
          isolationLevel: "Serializable",
        },
      );

      return res.json(ejemplarActualizado);
    } catch (error) {
      if (error.message === "EJEMPLAR_NO_EXISTE") {
        return res.status(404).json({
          error: "Ejemplar no encontrado.",
        });
      }

      if (error.message === "EJEMPLAR_RETIRADO") {
        return res.status(409).json({ error: "Un ejemplar retirado no se puede reactivar. Registrá una nueva copia si corresponde." });
      }

      if (error.message === "ESTADO_LOANED_INVALIDO") {
        return res.status(409).json({
          error:
            "LOANED requiere exactamente un préstamo activo o vencido y ninguna solicitud pendiente o aprobada.",
        });
      }

      if (error.message === "EJEMPLAR_CON_PRESTAMOS_ABIERTOS") {
        return res.status(409).json({
          error:
            "No se puede cambiar el estado: el ejemplar tiene préstamos pendientes, aprobados o activos.",
        });
      }

      if (error.message === "EJEMPLAR_MODIFICADO" || error.code === "P2034") {
        return res.status(409).json({
          error: "El ejemplar fue modificado simultáneamente. Intentá nuevamente.",
        });
      }

      console.error("Error al actualizar el estado del ejemplar:", error);

      return res.status(500).json({
        error: "No se pudo actualizar el estado del ejemplar.",
      });
    }
  },
);

module.exports = router;
