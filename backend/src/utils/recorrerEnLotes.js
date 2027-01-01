async function recorrerEnLotes({ obtenerLote, procesarItem, tamanoLote = 100 }) {
  if (typeof obtenerLote !== "function" || typeof procesarItem !== "function") throw new TypeError("obtenerLote y procesarItem deben ser funciones.");
  if (!Number.isInteger(tamanoLote) || tamanoLote < 1) throw new RangeError("tamanoLote debe ser un entero positivo.");
  let cursor = null;
  let procesados = 0;
  while (true) {
    const lote = await obtenerLote(cursor, tamanoLote);
    if (!Array.isArray(lote)) throw new TypeError("obtenerLote debe devolver un arreglo.");
    if (lote.length === 0) break;
    for (const elemento of lote) { await procesarItem(elemento); procesados += 1; }
    const ultimo = lote[lote.length - 1];
    if (!ultimo || (typeof ultimo.id !== "string" && typeof ultimo.id !== "number")) throw new TypeError("Cada elemento del lote debe tener un id string o numérico.");
    cursor = ultimo.id;
    if (lote.length < tamanoLote) break;
  }
  return procesados;
}
module.exports = recorrerEnLotes;
