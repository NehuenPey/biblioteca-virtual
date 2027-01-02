const test = require("node:test");
const assert = require("node:assert/strict");

const crearRateLimiter = require("../middlewares/rateLimiter");
const securityHeaders = require("../middlewares/securityHeaders");
const { validarEntorno, esSecretoJWTValido } = require("../src/config/validarEntorno");
const { obtenerParametrosPaginacion } = require("../src/utils/paginacionPrestamos");

function crearResponse() {
  return {
    headers: {},
    statusCode: 200,
    body: null,
    setHeader(nombre, valor) {
      this.headers[nombre] = valor;
    },
    status(codigo) {
      this.statusCode = codigo;
      return this;
    },
    json(body) {
      this.body = body;
      return this;
    },
  };
}

test("el limitador permite hasta el máximo y bloquea el siguiente intento", () => {
  let ahora = 1000;
  const limitar = crearRateLimiter({
    windowMs: 60_000,
    max: 2,
    now: () => ahora,
  });
  const req = { ip: "192.0.2.10" };
  let continuaciones = 0;

  for (let intento = 0; intento < 2; intento += 1) {
    const res = crearResponse();
    limitar(req, res, () => { continuaciones += 1; });
    assert.equal(res.statusCode, 200);
  }

  const bloqueada = crearResponse();
  limitar(req, bloqueada, () => { continuaciones += 1; });

  assert.equal(continuaciones, 2);
  assert.equal(bloqueada.statusCode, 429);
  assert.equal(bloqueada.headers["Retry-After"], "60");
  assert.match(bloqueada.body.error, /Demasiados intentos/);

  ahora += 60_001;
  const renovada = crearResponse();
  limitar(req, renovada, () => { continuaciones += 1; });
  assert.equal(renovada.statusCode, 200);
  assert.equal(continuaciones, 3);
});

test("el limitador separa clientes por IP", () => {
  const limitar = crearRateLimiter({ windowMs: 60_000, max: 1 });
  const primera = crearResponse();
  const segunda = crearResponse();

  limitar({ ip: "192.0.2.11" }, primera, () => {});
  limitar({ ip: "192.0.2.12" }, segunda, () => {});

  assert.equal(primera.statusCode, 200);
  assert.equal(segunda.statusCode, 200);
});

test("las cabeceras de seguridad se agregan antes de continuar", () => {
  const res = crearResponse();
  let continuo = false;

  securityHeaders({ secure: true }, res, () => { continuo = true; });

  assert.equal(continuo, true);
  assert.equal(res.headers["X-Content-Type-Options"], "nosniff");
  assert.equal(res.headers["X-Frame-Options"], "DENY");
  assert.equal(res.headers["Referrer-Policy"], "strict-origin-when-cross-origin");
  assert.equal(res.headers["Permissions-Policy"], "camera=(), microphone=(), geolocation=()");
  assert.equal(res.headers["Strict-Transport-Security"], "max-age=31536000; includeSubDomains");
  assert.equal(res.headers["X-Permitted-Cross-Domain-Policies"], "none");
});

test("la paginación acepta valores válidos y filtra por estado", () => {
  assert.deepEqual(obtenerParametrosPaginacion({ page: "2", limit: "6", estado: "ACTIVE" }), {
    page: 2,
    limit: 6,
    where: { estado: "ACTIVE" },
  });
  assert.deepEqual(obtenerParametrosPaginacion({}), {
    page: 1,
    limit: 6,
    where: {},
  });
});

test("la paginación rechaza parámetros inválidos", () => {
  assert.ok(obtenerParametrosPaginacion({ page: "0" }).error);
  assert.ok(obtenerParametrosPaginacion({ limit: "51" }).error);
  assert.ok(obtenerParametrosPaginacion({ page: ["1"] }).error);
  assert.ok(obtenerParametrosPaginacion({ estado: "UNKNOWN" }).error);
});

test("cada rate limiter mantiene una política independiente", () => {
  const estricta = crearRateLimiter({ windowMs: 60_000, max: 1 });
  const amplia = crearRateLimiter({ windowMs: 60_000, max: 3 });
  const ip = "192.0.2.30";
  const primera = crearResponse();
  const segunda = crearResponse();

  estricta({ ip }, primera, () => {});
  amplia({ ip }, segunda, () => {});

  assert.equal(primera.statusCode, 200);
  assert.equal(segunda.statusCode, 200);
  assert.equal(segunda.headers["RateLimit-Limit"], "3");
});

test("el rate limiter valida el límite de entradas", () => {
  assert.throws(
    () => crearRateLimiter({ maxEntries: 0 }),
    /maxEntries debe ser un entero positivo/,
  );
  assert.throws(
    () => crearRateLimiter({ maxEntries: 1.5 }),
    /maxEntries debe ser un entero positivo/,
  );
});


test("la configuración de producción rechaza un JWT_SECRET ausente o débil", () => {
  assert.throws(
    () => validarEntorno({ NODE_ENV: "production", JWT_SECRET: "corto" }),
    /JWT_SECRET es obligatorio y debe tener al menos 32 bytes/,
  );
  assert.throws(
    () => validarEntorno({ NODE_ENV: "production" }),
    /JWT_SECRET es obligatorio y debe tener al menos 32 bytes/,
  );
  assert.equal(esSecretoJWTValido("una-clave-de-produccion-segura-con-mas-de-32-bytes"), true);
});

test("la configuración rechaza un JWT_SECRET débil también en desarrollo", () => {
  assert.throws(
    () => validarEntorno({ NODE_ENV: "development", JWT_SECRET: "corto" }),
    /JWT_SECRET es obligatorio/,
  );
});

test("las cabeceras incluyen una CSP que bloquea scripts y marcos externos", () => {
  const res = crearResponse();
  securityHeaders({ secure: false }, res, () => {});
  assert.match(res.headers["Content-Security-Policy"], /script-src 'self'/);
  assert.match(res.headers["Content-Security-Policy"], /object-src 'none'/);
  assert.match(res.headers["Content-Security-Policy"], /frame-ancestors 'none'/);
});

test("el rate limiter no expulsa ventanas activas al alcanzar su capacidad", () => {
  let ahora = 1000;
  const limitar = crearRateLimiter({
    windowMs: 60_000,
    max: 5,
    maxEntries: 1,
    now: () => ahora,
  });
  const primera = crearResponse();
  limitar({ ip: "192.0.2.40" }, primera, () => {});
  assert.equal(primera.statusCode, 200);

  const segunda = crearResponse();
  limitar({ ip: "192.0.2.41" }, segunda, () => {});
  assert.equal(segunda.statusCode, 429);
  assert.equal(segunda.headers["Retry-After"], "60");

  ahora += 60_001;
  const renovada = crearResponse();
  limitar({ ip: "192.0.2.41" }, renovada, () => {});
  assert.equal(renovada.statusCode, 200);
});
