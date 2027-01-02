const express = require("express");
const prisma = require("../src/config/database");
const verificarToken = require("../middlewares/verificarToken");
const verificarRol = require("../middlewares/verificarRol");
const validarPortada = require("../src/utils/validarPortada");

const router = express.Router();

const crearRateLimiter = require("../middlewares/rateLimiter");
const limitarConsultasPublicas = crearRateLimiter({
  windowMs: 60 * 1000,
  max: 120,
  mensaje: "Se alcanzó el límite de consultas. Esperá un minuto e intentá nuevamente.",
});

const ESTADOS_PRESTAMOS_ABIERTOS = ["PENDING", "APPROVED", "ACTIVE", "OVERDUE"];

const LONGITUDES_MAXIMAS = {
  titulo: 180,
  autor: 160,
  editorial: 120,
  isbn: 32,
  genero: 80,
  sinopsis: 5000,
};


// Convierte un registro de PostgreSQL al formato que espera el frontend.
function formatearLibro(libro) {
  const copias = libro.copies || [];
  const stock = {
    total: 0,
    disponibles: 0,
    reservados: 0,
    prestados: 0,
    mantenimiento: 0,
  };

  for (const copia of copias) {
    if (copia.estado !== "RETIRED") {
      stock.total += 1;
    }

    const estadosPrestamo = new Set(copia.loans.map((prestamo) => prestamo.estado));

    if (copia.estado === "AVAILABLE" && estadosPrestamo.size === 0) {
      stock.disponibles += 1;
    }
    if (
      copia.estado === "AVAILABLE" &&
      (estadosPrestamo.has("PENDING") || estadosPrestamo.has("APPROVED"))
    ) {
      stock.reservados += 1;
    }
    if (
      copia.estado === "LOANED" ||
      estadosPrestamo.has("ACTIVE") ||
      estadosPrestamo.has("OVERDUE")
    ) {
      stock.prestados += 1;
    }
    if (copia.estado === "MAINTENANCE") {
      stock.mantenimiento += 1;
    }
  }

  return {
    id: libro.id,
    titulo: libro.titulo,
    autor: libro.autor,
    editorial: libro.editorial,
    isbn: libro.isbn,
    genero: libro.genero,
    anio: libro.anio,
    destacado: libro.destacado,
    sinopsis: libro.sinopsis,
    portada: libro.portada,
    stockRegistrado: copias.length,
    stockTotal: stock.total,
    stockDisponible: stock.disponibles,
    stockReservado: stock.reservados,
    stockPrestado: stock.prestados,
    stockMantenimiento: stock.mantenimiento,
    disponible: stock.disponibles > 0,
  };
}

// GET /api/libros
// Obtiene todos los libros desde PostgreSQL.
router.get("/", limitarConsultasPublicas, async (req, res) => {
  const libros = await prisma.book.findMany({
    include: {
      copies: {
        select: {
          estado: true,
          loans: {
            where: {
              estado: {
                in: ESTADOS_PRESTAMOS_ABIERTOS,
              },
            },
            select: {
              id: true,
              estado: true,
            },
          },
        },
      },
    },
    orderBy: {
      createdAt: "asc",
    },
  });

  res.json(libros.map(formatearLibro));
});

// GET /api/libros/:id
// Obtiene un libro específico por su ID.
router.get("/:id", limitarConsultasPublicas, async (req, res) => {
  const { id } = req.params;

  const libro = await prisma.book.findUnique({
    where: {
      id,
    },
    include: {
      copies: {
        select: {
          estado: true,
          loans: {
            where: {
              estado: {
                in: ESTADOS_PRESTAMOS_ABIERTOS,
              },
            },
            select: {
              id: true,
              estado: true,
            },
          },
        },
      },
    },
  });

  if (!libro) {
    return res.status(404).json({
      error: "Libro no encontrado",
    });
  }

  res.json(formatearLibro(libro));
});

router.post("/", verificarToken, verificarRol("ADMIN"), async (req, res) => {
  const {
    titulo,
    autor,
    editorial,
    isbn,
    genero,
    anio,
    sinopsis,
    portada,
    destacado,
    stock = 1,
  } = req.body ?? {};

  // Validar campos obligatorios.
  if (
    typeof titulo !== "string" ||
    !titulo.trim() ||
    typeof autor !== "string" ||
    !autor.trim() ||
    typeof genero !== "string" ||
    !genero.trim()
  ) {
    return res.status(400).json({
      error: "Título, autor y género son obligatorios.",
    });
  }

  for (const [campo, valor] of Object.entries({ titulo, autor, editorial, isbn, genero, sinopsis })) {
    const maximo = LONGITUDES_MAXIMAS[campo];
    if (typeof valor === "string" && valor.trim().length > maximo) {
      return res.status(400).json({ error: `El campo ${campo} no puede superar los ${maximo} caracteres.` });
    }
  }

  // Validar campos opcionales de texto.
  for (const [campo, valor] of Object.entries({
    editorial,
    isbn,
    sinopsis,
    portada,
  })) {
    if (valor !== undefined && valor !== null && typeof valor !== "string") {
      return res.status(400).json({
        error: `El campo ${campo} debe ser un texto o null.`,
      });
    }
  }

  if (!validarPortada(portada)) {
    return res.status(400).json({
      error: "La portada debe ser una imagen JPG, PNG o WebP válida de hasta 1 MB, una ruta local permitida o una URL HTTPS.",
    });
  }

  if (destacado !== undefined && typeof destacado !== "boolean") {
    return res.status(400).json({
      error: "El campo destacado debe ser booleano.",
    });
  }

  if (!Number.isInteger(stock) || stock < 0 || stock > 5000) {
    return res.status(400).json({
      error: "El stock inicial debe ser un entero entre 0 y 5000.",
    });
  }

  // Validar año, si fue proporcionado.
  if (
    anio !== undefined &&
    anio !== null &&
    (!Number.isInteger(anio) || anio < 0)
  ) {
    return res.status(400).json({
      error: "El año debe ser un número entero válido.",
    });
  }

  try {
    const libro = await prisma.$transaction(async (tx) => {
      const creado = await tx.book.create({
        data: {
          titulo: titulo.trim(),
          autor: autor.trim(),
          editorial: editorial?.trim() || null,
          isbn: isbn?.trim() || null,
          genero: genero.trim(),
          anio: anio ?? null,
          sinopsis: sinopsis?.trim() || null,
          portada: portada?.trim() || null,
          destacado: destacado ?? false,
        },
      });
      if (stock > 0) {
        await tx.bookCopy.createMany({
          data: Array.from({ length: stock }, (_, index) => ({
            bookId: creado.id,
            codigoInventario: `PAP-${creado.id}-${String(index + 1).padStart(4, "0")}`,
            estado: "AVAILABLE",
          })),
        });
      }
      return tx.book.findUnique({
        where: { id: creado.id },
        include: {
          copies: {
            select: {
              estado: true,
              loans: {
                where: { estado: { in: ESTADOS_PRESTAMOS_ABIERTOS } },
                select: { id: true, estado: true },
              },
            },
          },
        },
      });
    }, { isolationLevel: "Serializable" });

    return res.status(201).json(formatearLibro(libro));
  } catch (error) {
    // ISBN duplicado.
    if (error.code === "P2002") {
      return res.status(409).json({
        error: "Ya existe un libro con ese ISBN.",
      });
    }

    throw error;
  }
});

router.put("/:id", verificarToken, verificarRol("ADMIN"), async (req, res) => {
  const { id } = req.params;

  const camposPermitidos = [
    "titulo",
    "autor",
    "editorial",
    "isbn",
    "genero",
    "anio",
    "sinopsis",
    "portada",
    "destacado",
  ];

  const cuerpo = req.body && typeof req.body === "object" && !Array.isArray(req.body)
    ? req.body
    : {};
  const datos = {};

  // Solo aceptar campos permitidos.
  for (const campo of camposPermitidos) {
    if (Object.prototype.hasOwnProperty.call(cuerpo, campo)) {
      datos[campo] = cuerpo[campo];
    }
  }

  if (Object.keys(datos).length === 0) {
    return res.status(400).json({
      error: "Debés proporcionar al menos un campo para actualizar.",
    });
  }

  // Validar campos de texto.
  for (const campo of ["titulo", "autor", "genero"]) {
    if (
      campo in datos &&
      (typeof datos[campo] !== "string" || !datos[campo].trim())
    ) {
      return res.status(400).json({
        error: `El campo ${campo} debe ser un texto no vacío.`,
      });
    }
  }

  // Normalizar textos.
  for (const campo of camposPermitidos) {
    if (campo in datos && typeof datos[campo] === "string") {
      datos[campo] = datos[campo].trim();
    }
  }

  // Convertir textos opcionales vacíos a null.
  for (const campo of ["editorial", "isbn", "sinopsis", "portada"]) {
    if (campo in datos && datos[campo] === "") {
      datos[campo] = null;
    }
  }

  for (const [campo, valor] of Object.entries(datos)) {
    const maximo = LONGITUDES_MAXIMAS[campo];
    if (maximo && typeof valor === "string" && valor.length > maximo) {
      return res.status(400).json({ error: `El campo ${campo} no puede superar los ${maximo} caracteres.` });
    }
  }

  // Validar año.
  if (
    "anio" in datos &&
    datos.anio !== null &&
    (!Number.isInteger(datos.anio) || datos.anio < 0)
  ) {
    return res.status(400).json({
      error: "El año debe ser un número entero válido.",
    });
  }

  if ("portada" in datos && !validarPortada(datos.portada)) {
    return res.status(400).json({
      error: "La portada debe ser una imagen JPG, PNG o WebP válida de hasta 1 MB, una ruta local permitida o una URL HTTPS.",
    });
  }

  // Validar destacado.
  if ("destacado" in datos && typeof datos.destacado !== "boolean") {
    return res.status(400).json({
      error: "El campo destacado debe ser booleano.",
    });
  }

  // Validar campos opcionales.
  for (const campo of ["editorial", "isbn", "sinopsis", "portada"]) {
    if (
      campo in datos &&
      datos[campo] !== null &&
      typeof datos[campo] !== "string"
    ) {
      return res.status(400).json({
        error: `El campo ${campo} debe ser un texto o null.`,
      });
    }
  }

  try {
    const libro = await prisma.book.update({
      where: { id },
      data: datos,
      include: {
        copies: {
        select: {
          estado: true,
          loans: {
            where: {
              estado: {
                in: ESTADOS_PRESTAMOS_ABIERTOS,
              },
            },
            select: {
              id: true,
              estado: true,
            },
          },
        },
      },
      },
    });

    return res.json(formatearLibro(libro));
  } catch (error) {
    if (error.code === "P2025") {
      return res.status(404).json({
        error: "Libro no encontrado.",
      });
    }

    if (error.code === "P2002") {
      return res.status(409).json({
        error: "Ya existe un libro con ese ISBN.",
      });
    }

    throw error;
  }
});

router.delete("/:id", verificarToken, verificarRol("ADMIN"), async (req, res) => {
  const { id } = req.params;

  try {
    await prisma.$transaction(
      async (tx) => {
        const libro = await tx.book.findUnique({
          where: { id },
          include: {
            copies: {
              include: {
                loans: {
                  select: {
                    id: true,
                  },
                },
              },
            },
          },
        });

        if (!libro) {
          throw new Error("LIBRO_NO_EXISTE");
        }

        const tienePrestamos = libro.copies.some(
          (copia) => copia.loans.length > 0,
        );

        if (tienePrestamos) {
          throw new Error("LIBRO_CON_PRESTAMOS");
        }

        await tx.bookCopy.deleteMany({
          where: { bookId: id },
        });

        await tx.book.delete({
          where: { id },
        });
      },
      {
        isolationLevel: "Serializable",
      },
    );

    return res.json({
      mensaje: "Libro eliminado correctamente.",
      id,
    });
  } catch (error) {
    if (error.message === "LIBRO_NO_EXISTE" || error.code === "P2025") {
      return res.status(404).json({
        error: "Libro no encontrado.",
      });
    }

    if (error.message === "LIBRO_CON_PRESTAMOS" || error.code === "P2003") {
      return res.status(409).json({
        error: "No se puede eliminar el libro porque tiene préstamos registrados.",
      });
    }

    if (error.code === "P2034") {
      return res.status(409).json({
        error: "El libro fue modificado simultáneamente. Intentá nuevamente.",
      });
    }

    console.error("Error al eliminar libro:", error);

    return res.status(500).json({
      error: "No se pudo eliminar el libro.",
    });
  }
});

module.exports = router;
