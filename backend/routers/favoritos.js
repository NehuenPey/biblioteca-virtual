const express = require("express");
const prisma = require("../src/config/database");

const verificarToken = require("../middlewares/verificarToken");
const verificarRol = require("../middlewares/verificarRol");

const router = express.Router();

// Todas las operaciones requieren un lector autenticado.
router.use(verificarToken, verificarRol("READER"));

// GET /api/favoritos
// Lista los favoritos del usuario autenticado.
router.get("/", async (req, res) => {
  try {
    const favoritos = await prisma.favorite.findMany({
      where: {
        userId: req.usuario.id,
      },
      orderBy: {
        createdAt: "desc",
      },
      include: {
        book: {
          select: {
            id: true,
            titulo: true,
            autor: true,
            editorial: true,
            isbn: true,
            genero: true,
            anio: true,
            sinopsis: true,
            portada: true,
            destacado: true,
          },
        },
      },
    });

    return res.status(200).json({ favoritos });
  } catch (error) {
    console.error("Error al obtener favoritos:", error);

    return res.status(500).json({
      error: "No se pudieron obtener los favoritos.",
    });
  }
});

// POST /api/favoritos/:bookId
// Agrega un libro a los favoritos.
router.post("/:bookId", async (req, res) => {
  try {
    const { bookId } = req.params;

    if (typeof bookId !== "string" || !bookId.trim()) {
      return res.status(400).json({
        error: "El ID del libro es obligatorio.",
      });
    }

    const libro = await prisma.book.findUnique({
      where: {
        id: bookId.trim(),
      },
      select: {
        id: true,
      },
    });

    if (!libro) {
      return res.status(404).json({
        error: "El libro no existe.",
      });
    }

    const favorito = await prisma.favorite.upsert({
      where: {
        userId_bookId: {
          userId: req.usuario.id,
          bookId: libro.id,
        },
      },
      create: {
        userId: req.usuario.id,
        bookId: libro.id,
      },
      update: {},
      include: {
        book: {
          select: {
            id: true,
            titulo: true,
            autor: true,
          },
        },
      },
    });

    return res.status(200).json({
      mensaje: "El libro está guardado en tus favoritos.",
      favorito,
    });
  } catch (error) {
    console.error("Error al agregar favorito:", error);

    return res.status(500).json({
      error: "No se pudo agregar el libro a favoritos.",
    });
  }
});

// DELETE /api/favoritos/:bookId
// Elimina un libro de los favoritos del usuario autenticado.
router.delete("/:bookId", async (req, res) => {
  try {
    const { bookId } = req.params;

    if (typeof bookId !== "string" || !bookId.trim()) {
      return res.status(400).json({
        error: "El ID del libro es obligatorio.",
      });
    }

    const resultado = await prisma.favorite.deleteMany({
      where: {
        userId: req.usuario.id,
        bookId: bookId.trim(),
      },
    });

    if (resultado.count === 0) {
      return res.status(404).json({
        error: "El libro no estaba guardado en tus favoritos.",
      });
    }

    return res.status(200).json({
      mensaje: "El libro se quitó de tus favoritos.",
    });
  } catch (error) {
    console.error("Error al eliminar favorito:", error);

    return res.status(500).json({
      error: "No se pudo quitar el libro de favoritos.",
    });
  }
});

module.exports = router;
