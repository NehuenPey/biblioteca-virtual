const express = require("express");
const prisma = require("../src/config/database");
const verificarToken = require("../middlewares/verificarToken");
const verificarRol = require("../middlewares/verificarRol");

const router = express.Router();

router.use(verificarToken, verificarRol("ADMIN"));

// GET /api/estadisticas — resumen operativo exclusivo para administradores.
router.get("/", async (req, res) => {
  try {
    const ahora = new Date();
    const parametroPagina = req.query.paginaResenas;
    const paginaResenas = parametroPagina === undefined
      ? 1
      : typeof parametroPagina === "string" && /^[1-9][0-9]*$/.test(parametroPagina) && Number.isSafeInteger(Number(parametroPagina))
        ? Number(parametroPagina)
        : null;
    if (paginaResenas === null) {
      return res.status(400).json({ error: "El número de página de reseñas no es válido." });
    }
    const resenasPorPagina = 5;
    const inicioPeriodo = new Date(Date.UTC(ahora.getUTCFullYear(), ahora.getUTCMonth() - 11, 1));

    const [
      totalLibros,
      totalEjemplares,
      ejemplaresDisponibles,
      usuariosRegistrados,
      totalResenas,
      totalPrestamos,
      prestamosActivos,
      prestamosVencidos,
      prestamosAprobados,
      prestamosDevueltos,
      prestamosPendientes,
      prestamosRechazados,
      prestamosCancelados,
      prestamosPeriodo,
      prestamosPorEjemplar,
      ejemplares,
      favoritosPorLibro,
      resenasPorLibro,
      generos,
      prestamosRecientes,
      usuariosRecientes,
      resenasRecientes,
      resenasActividadRecientes,
    ] = await Promise.all([
      prisma.book.count(),
      prisma.bookCopy.count(),
      prisma.bookCopy.count({
        where: {
          estado: "AVAILABLE",
          loans: { none: { estado: { in: ["PENDING", "APPROVED", "ACTIVE", "OVERDUE"] } } },
        },
      }),
      prisma.user.count({ where: { role: "READER", activo: true } }),
      prisma.review.count(),
      prisma.loan.count(),
      prisma.loan.count({ where: { estado: "ACTIVE" } }),
      prisma.loan.count({ where: { estado: "OVERDUE" } }),
      prisma.loan.count({ where: { estado: "APPROVED" } }),
      prisma.loan.count({ where: { estado: "RETURNED" } }),
      prisma.loan.count({ where: { estado: "PENDING" } }),
      prisma.loan.count({ where: { estado: "REJECTED" } }),
      prisma.loan.count({ where: { estado: "CANCELLED" } }),
      prisma.loan.findMany({
        where: { fechaSolicitud: { gte: inicioPeriodo } },
        select: { fechaSolicitud: true },
      }),
      prisma.loan.groupBy({
        by: ["bookCopyId"],
        _count: { _all: true },
      }),
      prisma.bookCopy.findMany({
        select: { id: true, bookId: true, book: { select: { id: true, titulo: true, autor: true, genero: true } } },
      }),
      prisma.favorite.groupBy({ by: ["bookId"], _count: { _all: true } }),
      prisma.review.groupBy({
        by: ["bookId"],
        _avg: { calificacion: true },
        _count: { _all: true },
      }),
      prisma.book.groupBy({ by: ["genero"], _count: { _all: true }, orderBy: { _count: { genero: "desc" } } }),
      prisma.loan.findMany({
        take: 50,
        orderBy: [{ createdAt: "desc" }, { id: "desc" }],
        select: { id: true, estado: true, createdAt: true, user: { select: { nombre: true, apellido: true } }, bookCopy: { select: { book: { select: { titulo: true } } } } },
      }),
      prisma.user.findMany({
        where: { role: "READER" },
        take: 50,
        orderBy: [{ createdAt: "desc" }, { id: "desc" }],
        select: { id: true, nombre: true, apellido: true, createdAt: true },
      }),
      prisma.review.findMany({
        skip: (paginaResenas - 1) * resenasPorPagina,
        take: resenasPorPagina,
        orderBy: [{ createdAt: "desc" }, { id: "desc" }],
        select: { id: true, calificacion: true, comentario: true, createdAt: true, user: { select: { nombre: true, apellido: true } }, book: { select: { titulo: true } } },
      }),
      prisma.review.findMany({
        take: 50,
        orderBy: [{ createdAt: "desc" }, { id: "desc" }],
        select: { id: true, calificacion: true, createdAt: true, user: { select: { nombre: true, apellido: true } }, book: { select: { titulo: true } } },
      }),
    ]);

    const meses = [];
    for (let i = 11; i >= 0; i -= 1) {
      const fecha = new Date(Date.UTC(ahora.getUTCFullYear(), ahora.getUTCMonth() - i, 1));
      meses.push({
        clave: `${fecha.getUTCFullYear()}-${String(fecha.getUTCMonth() + 1).padStart(2, "0")}`,
        mes: new Intl.DateTimeFormat("es-AR", { month: "short", year: "2-digit", timeZone: "UTC" }).format(fecha),
        total: 0,
      });
    }
    const indiceMes = new Map(meses.map((mes) => [mes.clave, mes]));
    prestamosPeriodo.forEach(({ fechaSolicitud }) => {
      const clave = `${fechaSolicitud.getUTCFullYear()}-${String(fechaSolicitud.getUTCMonth() + 1).padStart(2, "0")}`;
      const mes = indiceMes.get(clave);
      if (mes) mes.total += 1;
    });

    const mapaEjemplares = new Map(ejemplares.map((ejemplar) => [ejemplar.id, ejemplar]));
    const ranking = new Map();
    prestamosPorEjemplar.forEach((grupo) => {
      const ejemplar = mapaEjemplares.get(grupo.bookCopyId);
      if (!ejemplar) return;
      const actual = ranking.get(ejemplar.bookId) || {
        id: ejemplar.book.id,
        titulo: ejemplar.book.titulo,
        autor: ejemplar.book.autor,
        genero: ejemplar.book.genero,
        prestamos: 0,
      };
      actual.prestamos += grupo._count._all;
      ranking.set(ejemplar.bookId, actual);
    });

    const mapaFavoritos = new Map(favoritosPorLibro.map((item) => [item.bookId, item._count._all]));
    const mapaResenas = new Map(resenasPorLibro.map((item) => [item.bookId, item]));
    const librosPopulares = [...ranking.entries()]
      .map(([bookId, libro]) => {
        const resenas = mapaResenas.get(bookId);
        return {
          ...libro,
          favoritos: mapaFavoritos.get(bookId) || 0,
          promedio: resenas?._avg.calificacion ? Number(resenas._avg.calificacion.toFixed(1)) : 0,
          cantidadResenas: resenas?._count._all || 0,
        };
      })
      .sort((a, b) => b.prestamos - a.prestamos || b.favoritos - a.favoritos || a.titulo.localeCompare(b.titulo, "es"));

    const actividad = [
      ...prestamosRecientes.map((item) => ({
        id: `prestamo-${item.id}`,
        tipo: "prestamo",
        fecha: item.createdAt,
        descripcion: `${item.user.nombre} ${item.user.apellido} solicitó «${item.bookCopy.book.titulo}»`,
        detalle: item.estado,
      })),
      ...usuariosRecientes.map((item) => ({
        id: `usuario-${item.id}`,
        tipo: "usuario",
        fecha: item.createdAt,
        descripcion: `Se registró ${item.nombre} ${item.apellido}`,
        detalle: "Nuevo lector",
      })),
      ...resenasActividadRecientes.map((item) => ({
        id: `resena-${item.id}`,
        tipo: "resena",
        fecha: item.createdAt,
        descripcion: `${item.user.nombre} ${item.user.apellido} reseñó «${item.book.titulo}»`,
        detalle: `${item.calificacion}/5 estrellas`,
      })),
    ]
      .sort((a, b) => new Date(b.fecha) - new Date(a.fecha) || a.id.localeCompare(b.id));

    return res.status(200).json({
      indicadores: {
        totalLibros,
        totalEjemplares,
        ejemplaresDisponibles,
        usuariosRegistrados,
        totalResenas,
        totalPrestamos,
        prestamosActivos,
        prestamosVencidos,
        prestamosAprobados,
        prestamosDevueltos,
        prestamosPendientes,
        prestamosRechazados,
        prestamosCancelados,
      },
      prestamosMensuales: meses,
      librosPopulares,
      generos: generos.map((item) => ({ genero: item.genero, total: item._count._all })),
      actividad,
      resenas: {
        items: resenasRecientes.map((item) => ({
          id: item.id,
          calificacion: item.calificacion,
          comentario: item.comentario,
          fecha: item.createdAt,
          lector: `${item.user.nombre} ${item.user.apellido}`,
          libro: item.book.titulo,
        })),
        pagina: paginaResenas,
        total: totalResenas,
        totalPaginas: Math.max(1, Math.ceil(totalResenas / resenasPorPagina)),
      },
    });
  } catch (error) {
    console.error("Error al generar estadísticas:", error);
    return res.status(500).json({ error: "No se pudieron cargar las estadísticas." });
  }
});

module.exports = router;
