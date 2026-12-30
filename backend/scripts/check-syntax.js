const fs = require("node:fs");
const path = require("node:path");
const vm = require("node:vm");

const backendRoot = path.resolve(__dirname, "..");
const projectRoot = path.resolve(backendRoot, "..");
const roots = [
  path.join(backendRoot, "server.js"),
  path.join(backendRoot, "routers"),
  path.join(backendRoot, "middlewares"),
  path.join(backendRoot, "src"),
  path.join(backendRoot, "scripts"),
  path.join(backendRoot, "test"),
  path.join(projectRoot, "assets", "js"),
];

function obtenerArchivosJavaScript(ruta) {
  if (!fs.existsSync(ruta)) return [];
  const stat = fs.statSync(ruta);

  if (stat.isFile()) {
    return ruta.endsWith(".js") ? [ruta] : [];
  }

  return fs.readdirSync(ruta, { withFileTypes: true }).flatMap((entrada) => {
    if (entrada.name === "node_modules" || entrada.name.startsWith(".")) {
      return [];
    }

    return obtenerArchivosJavaScript(path.join(ruta, entrada.name));
  });
}

const archivos = [...new Set(roots.flatMap(obtenerArchivosJavaScript))];
const errores = [];

for (const archivo of archivos) {
  try {
    new vm.Script(fs.readFileSync(archivo, "utf8"), { filename: archivo });
  } catch (error) {
    errores.push({ archivo, mensaje: error.message });
  }
}

if (errores.length) {
  errores.forEach(({ archivo, mensaje }) => {
    console.error(`ERROR ${path.relative(projectRoot, archivo)}: ${mensaje}`);
  });
  process.exitCode = 1;
} else {
  console.log(`Sintaxis JavaScript válida: ${archivos.length} archivos.`);
}
