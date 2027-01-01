const test = require("node:test");
const assert = require("node:assert/strict");
const recorrerEnLotes = require("../src/utils/recorrerEnLotes");

test("recorre todos los elementos en lotes y avanza por el último ID", async () => {
  const datos = Array.from({ length: 7 }, (_, i) => ({ id: i + 1 }));
  const vistos = [];
  const cursores = [];
  const total = await recorrerEnLotes({
    tamanoLote: 3,
    obtenerLote: async (cursor, take) => {
      cursores.push(cursor);
      return datos.filter(({ id }) => cursor === null || id > cursor).slice(0, take);
    },
    procesarItem: async ({ id }) => { vistos.push(id); },
  });
  assert.equal(total, 7);
  assert.deepEqual(vistos, [1, 2, 3, 4, 5, 6, 7]);
  assert.deepEqual(cursores, [null, 3, 6]);
});

test("procesa cada lote completo cuando se proporciona procesarLote", async () => {
  const datos = Array.from({ length: 5 }, (_, i) => ({ id: i + 1 }));
  const lotes = [];
  const total = await recorrerEnLotes({
    tamanoLote: 2,
    obtenerLote: async (cursor, take) => datos.filter(({ id }) => cursor === null || id > cursor).slice(0, take),
    procesarLote: async (lote) => { lotes.push(lote.map(({ id }) => id)); },
  });
  assert.equal(total, 5);
  assert.deepEqual(lotes, [[1, 2], [3, 4], [5]]);
});

test("un lote vacío termina sin procesar elementos", async () => {
  let procesados = 0;
  const total = await recorrerEnLotes({
    obtenerLote: async () => [],
    procesarItem: async () => { procesados += 1; },
  });
  assert.equal(total, 0);
  assert.equal(procesados, 0);
});

test("rechaza tamaños de lote inválidos", async () => {
  await assert.rejects(
    recorrerEnLotes({ obtenerLote: async () => [], procesarItem: async () => {}, tamanoLote: 0 }),
    /tamanoLote debe ser un entero positivo/,
  );
});
