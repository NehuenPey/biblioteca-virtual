const express = require("express");
const bcrypt = require("bcryptjs");
const prisma = require("../src/config/database");

const router = express.Router();
const { generarToken } = require("../src/utils/jwt");
const verificarToken = require("../middlewares/verificarToken");
const verificarRol = require("../middlewares/verificarRol");
const crearRateLimiter = require("../middlewares/rateLimiter");
const { notificarAdministradores } = require("../src/services/notificaciones");

const SALT_ROUNDS = 12;

const limitarIntentosLogin = crearRateLimiter({
  windowMs: 15 * 60 * 1000,
  max: 10,
  mensaje: "Demasiados intentos de inicio de sesión. Esperá 15 minutos antes de volver a intentarlo.",
});

const limitarRegistros = crearRateLimiter({
  windowMs: 60 * 60 * 1000,
  max: 5,
  mensaje: "Se alcanzó el límite de registros desde esta conexión. Esperá una hora e intentá nuevamente.",
});

// POST /api/auth/registro
// Registra un nuevo usuario con rol READER.
router.post("/registro", limitarRegistros, async (req, res) => {
  try {
    const { nombre, apellido, email, password } = req.body ?? {};

    if (
      typeof nombre !== "string" ||
      typeof apellido !== "string" ||
      typeof email !== "string" ||
      typeof password !== "string" ||
      !nombre.trim() ||
      !apellido.trim() ||
      !email.trim() ||
      !password
    ) {
      return res.status(400).json({
        error: "Todos los campos son obligatorios.",
      });
    }

    const emailNormalizado = email.trim().toLowerCase();
    const emailValido = /^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(emailNormalizado);

    if (nombre.trim().length > 80 || apellido.trim().length > 80) {
      return res.status(400).json({ error: "El nombre y el apellido no pueden superar los 80 caracteres." });
    }

    if (emailNormalizado.length > 254) {
      return res.status(400).json({ error: "El email no puede superar los 254 caracteres." });
    }

    if (!emailValido) {
      return res.status(400).json({
        error: "El formato del email no es válido.",
      });
    }

    if (password.length < 8) {
      return res.status(400).json({
        error: "La contraseña debe tener al menos 8 caracteres.",
      });
    }

    if (Buffer.byteLength(password, "utf8") > 72) {
      return res.status(400).json({ error: "La contraseña no puede superar los 72 bytes." });
    }

    const usuarioExistente = await prisma.user.findUnique({
      where: { email: emailNormalizado },
    });

    if (usuarioExistente) {
      return res.status(409).json({
        error: "Ya existe una cuenta registrada con ese email.",
      });
    }

    const passwordHash = await bcrypt.hash(password, SALT_ROUNDS);

    const usuario = await prisma.user.create({
      data: {
        nombre: nombre.trim(),
        apellido: apellido.trim(),
        email: emailNormalizado,
        passwordHash,
        role: "READER",
      },
      select: {
        id: true,
        nombre: true,
        apellido: true,
        email: true,
        role: true,
        activo: true,
        createdAt: true,
      },
    });

    try {
      await notificarAdministradores({
        type: "NEW_READER",
        titulo: "Nuevo lector registrado",
        mensaje: `${usuario.nombre} ${usuario.apellido} creó una cuenta en Papiro.`,
        entidadTipo: "USER",
        entidadId: usuario.id,
      });
    } catch (error) {
      console.error("No se pudo notificar el nuevo registro:", error);
    }

    return res.status(201).json({
      mensaje: "Usuario registrado correctamente.",
      usuario,
    });
  } catch (error) {
    console.error("Error al registrar usuario:", error);

    if (error.code === "P2002") {
      return res.status(409).json({
        error: "Ya existe una cuenta registrada con ese email.",
      });
    }

    return res.status(500).json({
      error: "Error interno al registrar el usuario.",
    });
  }
});

// POST /api/auth/login
// Limita intentos por IP para reducir ataques de fuerza bruta.
router.post("/login", limitarIntentosLogin, async (req, res) => {
  try {
    const { email, password } = req.body ?? {};

    if (
      typeof email !== "string" ||
      typeof password !== "string" ||
      !email.trim() ||
      !password
    ) {
      return res.status(400).json({
        error: "Email y contraseña son obligatorios.",
      });
    }

    const emailNormalizado = email.trim().toLowerCase();
    const usuario = await prisma.user.findUnique({
      where: { email: emailNormalizado },
    });

    if (!usuario) {
      return res.status(401).json({
        error: "Email o contraseña incorrectos.",
      });
    }

    if (!usuario.activo) {
      return res.status(403).json({
        error: "La cuenta se encuentra deshabilitada.",
      });
    }

    const passwordValida = await bcrypt.compare(password, usuario.passwordHash);

    if (!passwordValida) {
      return res.status(401).json({
        error: "Email o contraseña incorrectos.",
      });
    }

    const token = generarToken({
      id: usuario.id,
      role: usuario.role,
    });

    return res.status(200).json({
      mensaje: "Inicio de sesión exitoso.",
      token,
      usuario: {
        id: usuario.id,
        nombre: usuario.nombre,
        apellido: usuario.apellido,
        email: usuario.email,
        role: usuario.role,
      },
    });
  } catch (error) {
    console.error("Error al iniciar sesión:", error);

    return res.status(500).json({
      error: "Error interno al iniciar sesión.",
    });
  }
});

router.get("/perfil", verificarToken, (req, res) => {
  return res.status(200).json({
    mensaje: "Autenticación verificada correctamente.",
    usuario: req.usuario,
  });
});

// PATCH /api/auth/perfil
// Permite que cada usuario actualice únicamente su nombre y apellido.
router.patch("/perfil", verificarToken, async (req, res) => {
  try {
    const { nombre, apellido } = req.body ?? {};

    if (typeof nombre !== "string" || typeof apellido !== "string") {
      return res.status(400).json({
        error: "El nombre y el apellido son obligatorios.",
      });
    }

    const nombreNormalizado = nombre.trim();
    const apellidoNormalizado = apellido.trim();

    if (!nombreNormalizado || !apellidoNormalizado) {
      return res.status(400).json({
        error: "El nombre y el apellido no pueden quedar vacíos.",
      });
    }

    if (nombreNormalizado.length > 80 || apellidoNormalizado.length > 80) {
      return res.status(400).json({
        error: "El nombre y el apellido no pueden superar los 80 caracteres.",
      });
    }

    const usuario = await prisma.user.update({
      where: { id: req.usuario.id },
      data: {
        nombre: nombreNormalizado,
        apellido: apellidoNormalizado,
      },
      select: {
        id: true,
        nombre: true,
        apellido: true,
        email: true,
        role: true,
        activo: true,
        createdAt: true,
      },
    });

    return res.status(200).json({
      mensaje: "Tu perfil se actualizó correctamente.",
      usuario,
    });
  } catch (error) {
    console.error("Error al actualizar el perfil:", error);
    return res.status(500).json({
      error: "No se pudo actualizar tu perfil. Intentá nuevamente.",
    });
  }
});

router.get("/admin", verificarToken, verificarRol("ADMIN"), (req, res) => {
  return res.status(200).json({
    mensaje: "Acceso administrativo autorizado.",
    usuario: req.usuario,
  });
});

module.exports = router;
