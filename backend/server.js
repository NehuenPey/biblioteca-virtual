require("dotenv").config();

const { validarEntorno } = require("./src/config/validarEntorno");
const { advertencias } = validarEntorno();
advertencias.forEach((mensaje) => console.warn(`[Configuración] ${mensaje}`));

const express = require("express");
const path = require("path");
const prisma = require("./src/config/database");

const logger = require("./middlewares/logger");
const securityHeaders = require("./middlewares/securityHeaders");
const librosRouter = require("./routers/libros");
const ejemplaresRouter = require("./routers/ejemplares");
const authRouter = require("./routers/auth");
const prestamosRouter = require("./routers/prestamos");
const actualizarPrestamosVencidos = require("./src/services/actualizarPrestamosVencidos");
const favoritosRouter = require("./routers/favoritos");
const resenasRouter = require("./routers/resenas");
const estadisticasRouter = require("./routers/estadisticas");
const notificacionesRouter = require("./routers/notificaciones");

const app = express();
const PORT = process.env.PORT || 4000;

app.disable("x-powered-by");

// Render y otros proveedores habituales colocan un proxy delante de Node.
app.set("trust proxy", process.env.NODE_ENV === "production" ? 1 : false);

app.use(securityHeaders);
app.use(logger);
app.use(express.json({ limit: "2mb" }));

// Archivos estáticos: únicamente recursos públicos.
app.use("/assets", express.static(path.join(__dirname, "../assets")));

// Rutas de la API.
app.use("/api/libros", librosRouter);
app.use("/api", ejemplaresRouter);
app.use("/api/auth", authRouter);
app.use("/api/prestamos", prestamosRouter);
app.use("/api/favoritos", favoritosRouter);
app.use("/api/resenas", resenasRouter);
app.use("/api/estadisticas", estadisticasRouter);
app.use("/api/notificaciones", notificacionesRouter);

// Páginas públicas permitidas.
const FRONTEND_PAGES = [
  "index.html",
  "catalogo.html",
  "libro.html",
  "prestamos.html",
  "contacto.html",
  "login.html",
  "registro.html",
  "admin-prestamos.html",
  "admin-inventario.html",
  "admin-estadisticas.html",
  "favoritos.html",
  "perfil.html",
];

app.get("/", (req, res) => {
  res.sendFile(path.join(__dirname, "../index.html"));
});

app.get("/:page", (req, res, next) => {
  if (!FRONTEND_PAGES.includes(req.params.page)) {
    return next();
  }

  res.sendFile(path.join(__dirname, "..", req.params.page));
});

// Comprobación de disponibilidad del servidor y la base de datos.
app.get("/api/health", async (req, res) => {
  try {
    await prisma.$queryRaw`SELECT 1`;
    return res.status(200).json({ status: "ok", database: "connected" });
  } catch (error) {
    console.error("Health check: base de datos no disponible:", error);
    return res.status(503).json({ status: "degraded", database: "disconnected" });
  }
});

// Ruta no encontrada.
app.use((req, res) => {
  res.status(404).json({
    error: "Ruta no encontrada",
  });
});

// Manejo centralizado de errores.
app.use((err, req, res, next) => {
  if (res.headersSent) {
    return next(err);
  }

  if (err instanceof SyntaxError && err.status === 400 && "body" in err) {
    return res.status(400).json({
      error: "El cuerpo de la solicitud contiene JSON inválido.",
    });
  }

  if (err.type === "entity.too.large") {
    return res.status(413).json({
      error: "El cuerpo de la solicitud supera el tamaño permitido.",
    });
  }

  console.error(err);

  return res.status(500).json({
    error: "Error interno del servidor",
  });
});

const INTERVALO_ACTUALIZACION_PRESTAMOS = 15 * 60 * 1000;

let actualizacionPrestamosEnCurso = false;

async function ejecutarActualizacionPrestamosVencidos() {
  if (actualizacionPrestamosEnCurso) return;
  actualizacionPrestamosEnCurso = true;

  try {
    const resultado = await actualizarPrestamosVencidos();

    if (resultado.count > 0) {
      console.log(`Préstamos marcados como vencidos: ${resultado.count}`);
    }
  } catch (error) {
    console.error("No se pudieron actualizar los préstamos vencidos:", error);
  } finally {
    actualizacionPrestamosEnCurso = false;
  }
}

app.listen(PORT, () => {
  console.log(`Servidor Papiro escuchando en el puerto ${PORT}`);

  ejecutarActualizacionPrestamosVencidos();

  const intervaloPrestamos = setInterval(
    ejecutarActualizacionPrestamosVencidos,
    INTERVALO_ACTUALIZACION_PRESTAMOS,
  );

  intervaloPrestamos.unref();
});
