const LONGITUD_MINIMA_JWT_SECRET = 32;

function esSecretoJWTValido(secret) {
  if (typeof secret !== "string") return false;
  const normalizado = secret.trim();
  if (Buffer.byteLength(normalizado, "utf8") < LONGITUD_MINIMA_JWT_SECRET) return false;
  if (/^(reemplazar|change.?me|your.?secret|secret|password|123456)/i.test(normalizado)) return false;
  return true;
}

function validarEntorno(env = process.env) {
  if (!esSecretoJWTValido(env.JWT_SECRET)) {
    throw new Error(
      "Configuración de entorno inválida: JWT_SECRET es obligatorio y debe tener al menos 32 bytes. Generá un secreto aleatorio y configurá uno distinto en cada entorno.",
    );
  }

  return { advertencias: [] };
}

module.exports = { validarEntorno, esSecretoJWTValido };
