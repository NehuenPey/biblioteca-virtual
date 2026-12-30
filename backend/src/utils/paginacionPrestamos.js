const ESTADOS_PERMITIDOS = [
  "PENDING",
  "APPROVED",
  "ACTIVE",
  "OVERDUE",
  "RETURNED",
  "REJECTED",
  "CANCELLED",
];

function leerEntero(valor, predeterminado) {
  if (valor === undefined) return predeterminado;
  if (typeof valor !== "string" || !valor.trim()) return null;

  const numero = Number(valor);
  return Number.isSafeInteger(numero) ? numero : null;
}

function obtenerParametrosPaginacion(query = {}) {
  const page = leerEntero(query.page, 1);
  const limit = leerEntero(query.limit, 6);
  const estado = query.estado;

  if (page === null || page < 1 || limit === null || limit < 1 || limit > 50) {
    return {
      error: "Los parámetros de paginación no son válidos. Usá page >= 1 y limit entre 1 y 50.",
    };
  }

  if (
    estado !== undefined &&
    (typeof estado !== "string" || !ESTADOS_PERMITIDOS.includes(estado))
  ) {
    return { error: "El filtro de estado no es válido." };
  }

  return {
    page,
    limit,
    where: estado ? { estado } : {},
  };
}

module.exports = { obtenerParametrosPaginacion };
