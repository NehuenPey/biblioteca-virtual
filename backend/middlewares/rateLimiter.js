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

  const ventanas = new Map();

  return (req, res, next) => {
    const ahora = now();
    const clave = req.ip || req.socket?.remoteAddress || "unknown";
    let ventana = ventanas.get(clave);

    if (!ventana || ventana.resetAt <= ahora) {
      if (!ventana && ventanas.size >= maxEntries) {
        limpiarVentanasExpiradas(ventanas, ahora);
      }

      if (!ventana && ventanas.size >= maxEntries) {
        let proximoReinicio = Infinity;
        for (const item of ventanas.values()) {
          if (item.resetAt < proximoReinicio) proximoReinicio = item.resetAt;
        }
        const segundosRestantes = Math.max(1, Math.ceil((proximoReinicio - ahora) / 1000));
        res.setHeader("RateLimit-Limit", String(max));
        res.setHeader("RateLimit-Remaining", "0");
        res.setHeader("RateLimit-Reset", String(segundosRestantes));
        res.setHeader("Retry-After", String(segundosRestantes));
        return res.status(429).json({
          error: "El servicio está recibiendo demasiadas solicitudes. Esperá unos minutos e intentá nuevamente.",
        });
      }

      ventana = { count: 0, resetAt: ahora + windowMs };
      ventanas.set(clave, ventana);
    }

    ventana.count += 1;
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
