function limpiarVentanasExpiradas(ventanas, ahora) {
  for (const [clave, ventana] of ventanas) {
    if (ventana.resetAt <= ahora) ventanas.delete(clave);
  }
}

function crearRateLimiter({
  windowMs = 15 * 60 * 1000,
  max = 10,
  mensaje = "Demasiados intentos. Esperá unos minutos antes de volver a intentarlo.",
  now = Date.now,
  maxEntries = 10000,
} = {}) {
  if (!Number.isFinite(windowMs) || windowMs <= 0) {
    throw new Error("windowMs debe ser un número positivo.");
  }
  if (!Number.isInteger(max) || max < 1) {
    throw new Error("max debe ser un entero positivo.");
  }
  if (!Number.isInteger(maxEntries) || maxEntries < 1) {
    throw new Error("maxEntries debe ser un entero positivo.");
  }

  // Cada limitador mantiene su propia ventana para no mezclar políticas.
  const ventanas = new Map();

  return (req, res, next) => {
    const ahora = now();
    const clave = req.ip || req.socket?.remoteAddress || "unknown";
    let ventana = ventanas.get(clave);

    if (!ventana || ventana.resetAt <= ahora) {
      ventana = { count: 0, resetAt: ahora + windowMs };
      ventanas.set(clave, ventana);
    }

    ventana.count += 1;

    if (ventanas.size > maxEntries) {
      limpiarVentanasExpiradas(ventanas, ahora);
      while (ventanas.size > maxEntries) {
        ventanas.delete(ventanas.keys().next().value);
      }
    }

    const restantes = Math.max(0, max - ventana.count);
    const segundosRestantes = Math.max(1, Math.ceil((ventana.resetAt - ahora) / 1000));

    res.setHeader("RateLimit-Limit", String(max));
    res.setHeader("RateLimit-Remaining", String(restantes));
    res.setHeader("RateLimit-Reset", String(segundosRestantes));

    if (ventana.count > max) {
      res.setHeader("Retry-After", String(segundosRestantes));
      return res.status(429).json({ error: mensaje });
    }

    return next();
  };
}

module.exports = crearRateLimiter;
