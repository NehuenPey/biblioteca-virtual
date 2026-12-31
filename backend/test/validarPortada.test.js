const test = require("node:test");
const assert = require("node:assert/strict");
const validarPortada = require("../src/utils/validarPortada");

test("permite portada vacía, ruta local segura y URL HTTPS", () => {
  assert.equal(validarPortada(null), true);
  assert.equal(validarPortada(""), true);
  assert.equal(validarPortada("/assets/img/portada.jpg"), true);
  assert.equal(validarPortada("https://cdn.example.com/portada.webp"), true);
});

test("rechaza rutas locales con traversal y URL no HTTPS", () => {
  assert.equal(validarPortada("/assets/img/../secret.txt"), false);
  assert.equal(validarPortada("http://example.com/portada.jpg"), false);
});

test("acepta data URLs con firmas JPEG, PNG y WebP", () => {
  const jpeg = Buffer.from([0xff, 0xd8, 0xff, 0x00]).toString("base64");
  const png = Buffer.from([0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a]).toString("base64");
  const webp = Buffer.from("RIFF0000WEBP").toString("base64");

  assert.equal(validarPortada(`data:image/jpeg;base64,${jpeg}`), true);
  assert.equal(validarPortada(`data:image/png;base64,${png}`), true);
  assert.equal(validarPortada(`data:image/webp;base64,${webp}`), true);
});

test("rechaza formatos no permitidos, firmas falsas y datos malformados", () => {
  assert.equal(validarPortada("data:image/svg+xml;base64,PHN2Zz4="), false);
  assert.equal(validarPortada("data:image/png;base64,SGVsbG8="), false);
  assert.equal(validarPortada("data:image/jpeg;base64,%%%"), false);
});

test("rechaza imágenes codificadas mayores a 1 MB", () => {
  const grande = Buffer.alloc(1024 * 1024 + 1);
  grande[0] = 0xff;
  grande[1] = 0xd8;
  grande[2] = 0xff;
  const dataUrl = `data:image/jpeg;base64,${grande.toString("base64")}`;
  assert.equal(validarPortada(dataUrl), false);
});
