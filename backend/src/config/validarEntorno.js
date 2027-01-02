const LONGITUD_MINIMA_JWT_SECRET = 32;

function esSecretoJWTValido(secret) {
  if (typeof secret !== "string") return false;
  const normalizado = secret.trim();
  if (Buffer.byteLength(normalizado, "utf8") < LONGITUD_MINIMA_JWT_SECRET) return false;
  if (/^(reemplazar|change.?me|your.?secret|secret|password|123456)/i.test(normalizado)) return false;
  return true;
}

function validarEntorno(env = process.env) {
  const errores = [];
  const advertencias = [];

  if (!esSecretoJWTValido(env.JWT_SECRET)) {
    const mensaje = "JWT_SECRET debe estar configurado con al menos 32 bytes y no puede ser un valor de ejemplo.";
    if (env.NODE_ENV === "production") errores.push(mensaje);
    else advertencias.push(mensaje);
  }

  if (errores.length) {
    throw new Error(`Configuración de entorno inválida: ${errores.join(" ")}`);
  }

  return { advertencias };
}

module.exports = { validarEntorno, esSecretoJWTValido };
