const express = require("express");
const prisma = require("../src/config/database");
const verificarToken = require("../middlewares/verificarToken");
const verificarRol = require("../middlewares/verificarRol");

const router = express.Router();

const ESTADOS_PRESTAMOS_ABIERTOS = ["PENDING", "APPROVED", "ACTIVE", "OVERDUE"];

function validarPortada(valor) {
  if (valor === undefined || valor === null || valor === "") return true;
  if (typeof valor !== "string") return false;

  if (valor.startsWith("/assets/img/")) {
    return !valor.split("/").includes("..");
  }

  if (valor.startsWith("https://")) {
    try {
      return new URL(valor).protocol === "https:";
    } catch {
      return false;
    }
  }

  const coincidencia = valor.match(/^data:image\/(jpeg|png|webp);base64,([A-Za-z0-9+/]+={0,2})$/);
  if (!coincidencia) return false;

  const [, formato, contenido] = coincidencia;
  const bytes = Buffer.from(contenido, "base64");
  if (bytes.length === 0 || bytes.length > 1024 * 1024) return false;

  if (formato === "jpeg") {
    return bytes.length >= 3 && bytes[0] === 0xff && bytes[1] === 0xd8 && bytes[2] === 0xff;
  }
  if (formato === "png") {
    return bytes.length >= 8 &&
      bytes.subarray(0, 8).equals(Buffer.from([0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a]));
  }
  return bytes.length >= 12 &&
    bytes.toString("ascii", 0, 4) === "RIFF" &&
    bytes.toString("ascii", 8, 12) === "WEBP";
}


// Convierte un registro de PostgreSQL al formato que espera el frontend.
function formatearLibro(libro) {
  const copias = libro.copies || [];
  const disponibles = copias.filter(
    (copia) => copia.estado === "AVAILABLE" && copia.loans.length === 0,
  ).length;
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
    stockTotal: copias.filter((copia) => copia.estado !== "RETIRED").length,
    stockDisponible: disponibles,
    stockPrestado: copias.filter((copia) => ["LOANED"].includes(copia.estado)).length,
    stockMantenimiento: copias.filter((copia) => copia.estado === "MAINTENANCE").length,
    disponible: disponibles > 0,
  };
}

// GET /api/libros
// Obtiene todos los libros desde PostgreSQL.
router.get("/", async (req, res) => {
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
router.get("/:id", async (req, res) => {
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
                select: { id: true },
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

  const datos = {};

  // Solo aceptar campos permitidos.
  for (const campo of camposPermitidos) {
    if (Object.prototype.hasOwnProperty.call(req.body, campo)) {
      datos[campo] = req.body[campo];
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
