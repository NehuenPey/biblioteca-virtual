const selectorLibroInventario = document.getElementById("inventario-libro");
const busquedaLibroInventario = document.getElementById("inventario-busqueda-libro");
const gridLibrosInventario = document.getElementById("inventario-libros-grid");
const paginacionInventario = document.getElementById("inventario-paginacion");
const resumenPaginacionInventario = document.getElementById("inventario-paginacion-resumen");
const paginaActualInventario = document.getElementById("inventario-pagina-actual");
const botonPaginaAnterior = document.getElementById("inventario-pagina-anterior");
const botonPaginaSiguiente = document.getElementById("inventario-pagina-siguiente");
const LIBROS_POR_PAGINA = 24;
let paginaLibrosInventario = 1;
const mensajeInventario = document.getElementById("inventario-mensaje");
const detalleInventario = document.getElementById("inventario-detalle");
const listaInventario = document.getElementById("inventario-lista");
const filtroInventario = document.getElementById("inventario-filtro");
const formularioStock = document.getElementById("formulario-stock");
const formularioIngresoEjemplares = document.getElementById("formulario-ingreso-ejemplares");
const cantidadIngresoEjemplares = document.getElementById("inventario-ingreso-cantidad");
const resumenIngresoEjemplares = document.getElementById("inventario-ingreso-resumen");

const ETIQUETAS_INVENTARIO = {
  AVAILABLE: "Disponible",
  RESERVED: "Reservado",
  LOANED: "Prestado",
  MAINTENANCE: "En mantenimiento",
  RETIRED: "Retirado",
};

let librosInventario = [];
let ejemplaresInventario = [];
let libroSeleccionado = null;
let cargandoInventario = false;
let solicitudInventario = 0;

function elementoInventario(tag, className, content) {
  const node = document.createElement(tag);
  if (className) node.className = className;
  if (content !== undefined) node.textContent = content;
  return node;
}

function mostrarMensajeInventario(mensaje = "", tipo = "") {
  mensajeInventario.textContent = mensaje;
  mensajeInventario.className = "admin-mensaje";
  if (tipo) mensajeInventario.classList.add(`admin-mensaje-${tipo}`);
}

async function peticionInventario(url, options = {}) {
  const token = obtenerToken();
  if (!token) {
    window.location.replace("login.html");
    throw new Error("La sesión expiró. Iniciá sesión nuevamente.");
  }
  const respuesta = await fetch(url, {
    ...options,
    headers: {
      ...(options.body ? { "Content-Type": "application/json" } : {}),
      Authorization: `Bearer ${token}`,
      ...options.headers,
    },
  });
  const datos = await respuesta.json().catch(() => ({}));
  if (respuesta.status === 401) {
    cerrarSesion();
    window.location.replace("login.html");
    throw new Error("La sesión expiró. Iniciá sesión nuevamente.");
  }
  if (!respuesta.ok) throw new Error(datos.error || "No se pudo completar la operación.");
  return datos;
}

function estadoEjemplar(ejemplar) {
  if (["PENDING", "APPROVED"].includes(ejemplar.estadoPrestamoAbierto)) {
    return "RESERVED";
  }
  if (["ACTIVE", "OVERDUE"].includes(ejemplar.estadoPrestamoAbierto)) {
    return "LOANED";
  }
  return ejemplar.estado;
}

function normalizarBusquedaInventario(valor = "") {
  return String(valor).normalize("NFD").replace(/[\u0300-\u036f]/g, "").toLocaleLowerCase("es").trim();
}

function renderizarSelectorLibrosInventario() {
  const consulta = normalizarBusquedaInventario(busquedaLibroInventario.value);
  const seleccion = selectorLibroInventario.value;
  const filtrados = librosInventario.filter((libro) =>
    normalizarBusquedaInventario(`${libro.titulo} ${libro.autor} ${libro.isbn || ""}`).includes(consulta)
  );

  const totalPaginas = Math.max(1, Math.ceil(filtrados.length / LIBROS_POR_PAGINA));
  paginaLibrosInventario = Math.min(paginaLibrosInventario, totalPaginas);
  const inicio = (paginaLibrosInventario - 1) * LIBROS_POR_PAGINA;
  const librosVisibles = filtrados.slice(inicio, inicio + LIBROS_POR_PAGINA);

  paginacionInventario.hidden = filtrados.length <= LIBROS_POR_PAGINA;
  resumenPaginacionInventario.textContent = filtrados.length
    ? `Mostrando ${inicio + 1}–${Math.min(inicio + LIBROS_POR_PAGINA, filtrados.length)} de ${filtrados.length} libros`
    : "No hay libros para mostrar";
  paginaActualInventario.textContent = `Página ${paginaLibrosInventario} de ${totalPaginas}`;
  botonPaginaAnterior.disabled = paginaLibrosInventario <= 1;
  botonPaginaSiguiente.disabled = paginaLibrosInventario >= totalPaginas;

  if (filtrados.length === 0) {
    gridLibrosInventario.replaceChildren(elementoInventario("p", "inventario-vacio", "No se encontraron libros con esa búsqueda."));
    return;
  }

  const fragmento = document.createDocumentFragment();
  librosVisibles.forEach((libro) => {
    const tarjeta = elementoInventario("button", "inventario-libro-opcion");
    tarjeta.type = "button";
    tarjeta.setAttribute("aria-pressed", String(libro.id === seleccion));
    tarjeta.setAttribute("aria-label", `Gestionar ${libro.titulo}, de ${libro.autor}`);
    tarjeta.append(
      elementoInventario("strong", "inventario-libro-opcion-titulo", libro.titulo),
      elementoInventario("span", "inventario-libro-opcion-autor", libro.autor || "Autor no informado"),
      elementoInventario("span", "inventario-libro-opcion-stock", `${Number(libro.stockDisponible || 0)} disponibles · ${Number(libro.stockRegistrado ?? libro.stockTotal ?? 0)} ejemplares`)
    );
    tarjeta.addEventListener("click", async () => {
      selectorLibroInventario.value = libro.id;
      renderizarSelectorLibrosInventario();
      await cargarEjemplaresInventario();
      detalleInventario.scrollIntoView({ behavior: "smooth", block: "start" });
    });
    fragmento.appendChild(tarjeta);
  });
  gridLibrosInventario.replaceChildren(fragmento);
}

function actualizarResumenGlobal() {
  const totalLibros = librosInventario.length;
  const totalCopias = librosInventario.reduce((sum, libro) => sum + Number(libro.stockRegistrado ?? libro.stockTotal ?? 0), 0);
  const disponibles = librosInventario.reduce((sum, libro) => sum + Number(libro.stockDisponible || 0), 0);
  document.getElementById("inventario-total-libros").textContent = String(totalLibros);
  document.getElementById("inventario-total-copias").textContent = String(totalCopias);
  document.getElementById("inventario-disponibles").textContent = String(disponibles);
  document.getElementById("inventario-no-disponibles").textContent = String(Math.max(0, totalCopias - disponibles));
}

async function cargarLibrosInventario() {
  const datos = await peticionInventario("/api/libros");
  if (!Array.isArray(datos)) throw new Error("La respuesta del catálogo no es válida.");
  librosInventario = datos;
  const seleccionado = selectorLibroInventario.value;
  selectorLibroInventario.replaceChildren(new Option("Seleccioná un libro", ""));
  const fragmento = document.createDocumentFragment();
  [...datos].sort((a, b) => a.titulo.localeCompare(b.titulo, "es")).forEach((libro) => {
    fragmento.appendChild(new Option(`${libro.titulo} · ${libro.autor}`, libro.id));
  });
  selectorLibroInventario.appendChild(fragmento);
  if (datos.some((libro) => libro.id === seleccionado)) selectorLibroInventario.value = seleccionado;
  actualizarResumenGlobal();
  renderizarSelectorLibrosInventario();
}

function crearAccionEjemplar(texto, estado, ejemplar) {
  const boton = elementoInventario("button", "inventario-accion", texto);
  boton.type = "button";
  boton.addEventListener("click", () => cambiarEstadoEjemplar(ejemplar, estado, boton));
  return boton;
}

function crearTarjetaEjemplar(ejemplar) {
  const estado = estadoEjemplar(ejemplar);
  const tarjeta = elementoInventario("article", "inventario-ejemplar");
  const encabezado = elementoInventario("div", "inventario-ejemplar-encabezado");
  const codigo = elementoInventario("strong", "inventario-codigo", ejemplar.codigoInventario);
  const badge = elementoInventario("span", `inventario-estado inventario-estado-${estado.toLowerCase()}`, ETIQUETAS_INVENTARIO[estado] || "Estado desconocido");
  encabezado.append(codigo, badge);

  const fecha = ejemplar.createdAt
    ? new Intl.DateTimeFormat("es-AR", { dateStyle: "medium" }).format(new Date(ejemplar.createdAt))
    : "—";
  const metadata = elementoInventario("p", "inventario-ejemplar-fecha", `Registrado: ${fecha}`);
  const acciones = elementoInventario("div", "inventario-ejemplar-acciones");

  if (estado === "AVAILABLE") {
    acciones.append(
      crearAccionEjemplar("Enviar a mantenimiento", "MAINTENANCE", ejemplar),
      crearAccionEjemplar("Retirar ejemplar", "RETIRED", ejemplar),
    );
  } else if (estado === "MAINTENANCE") {
    acciones.append(
      crearAccionEjemplar("Marcar disponible", "AVAILABLE", ejemplar),
      crearAccionEjemplar("Retirar ejemplar", "RETIRED", ejemplar),
    );
  } else if (estado === "RESERVED") {
    const aviso = elementoInventario("span", "inventario-sin-acciones", "Tiene una solicitud aprobada o pendiente. Gestioná el préstamo desde Administración.");
    acciones.appendChild(aviso);
  } else if (estado === "LOANED") {
    acciones.appendChild(elementoInventario("span", "inventario-sin-acciones", "La devolución se registra desde Gestión de préstamos."));
  } else {
    acciones.appendChild(elementoInventario("span", "inventario-sin-acciones", "Este ejemplar está retirado y no se puede reactivar desde esta pantalla."));
  }

  tarjeta.append(encabezado, metadata, acciones);
  return tarjeta;
}

const EJEMPLARES_POR_CARGA = 20;
const ORDEN_ESTADOS_INVENTARIO = ["AVAILABLE", "RESERVED", "LOANED", "MAINTENANCE", "RETIRED"];

function renderizarContenidoGrupoInventario(grupo, ejemplares, cantidadVisible = EJEMPLARES_POR_CARGA) {
  const contenido = grupo.querySelector(".inventario-grupo-contenido");
  const anteriores = Number(grupo.dataset.renderizados || 0);
  const limite = Math.min(cantidadVisible, ejemplares.length);
  const fragmento = document.createDocumentFragment();

  ejemplares.slice(anteriores, limite).forEach((ejemplar) => {
    fragmento.appendChild(crearTarjetaEjemplar(ejemplar));
  });

  if (anteriores === 0) contenido.replaceChildren(fragmento);
  else contenido.querySelector(".inventario-mostrar-mas")?.remove();

  grupo.dataset.renderizados = String(limite);

  if (limite < ejemplares.length) {
    const boton = elementoInventario(
      "button",
      "inventario-mostrar-mas",
      `Mostrar más (${ejemplares.length - limite} restantes)`,
    );
    boton.type = "button";
    boton.addEventListener("click", () => {
      renderizarContenidoGrupoInventario(grupo, ejemplares, Math.min(limite + EJEMPLARES_POR_CARGA, ejemplares.length));
    });
    contenido.appendChild(boton);
  }
}

function renderizarEjemplaresInventario() {
  const filtro = filtroInventario.value;
  const filtrados = ejemplaresInventario.filter((ejemplar) => filtro === "ALL" || estadoEjemplar(ejemplar) === filtro);
  document.getElementById("inventario-cantidad-ejemplares").textContent =
    `${filtrados.length} de ${ejemplaresInventario.length} ejemplares`;

  if (filtrados.length === 0) {
    listaInventario.replaceChildren(elementoInventario("p", "inventario-vacio", "No hay ejemplares para el filtro seleccionado."));
    return;
  }

  const grupos = new Map();
  for (const estado of ORDEN_ESTADOS_INVENTARIO) grupos.set(estado, []);
  for (const ejemplar of filtrados) grupos.get(estadoEjemplar(ejemplar))?.push(ejemplar);

  const fragmento = document.createDocumentFragment();
  for (const estado of ORDEN_ESTADOS_INVENTARIO) {
    const ejemplares = grupos.get(estado);
    if (!ejemplares.length) continue;

    const grupo = elementoInventario("details", "inventario-grupo");
    const encabezado = elementoInventario("summary", "inventario-grupo-resumen");
    const nombre = elementoInventario("strong", "inventario-grupo-nombre", ETIQUETAS_INVENTARIO[estado]);
    const cantidad = elementoInventario("span", "inventario-grupo-cantidad", String(ejemplares.length));
    encabezado.append(nombre, cantidad);

    const contenido = elementoInventario("div", "inventario-grupo-contenido");
    grupo.append(encabezado, contenido);
    grupo.addEventListener("toggle", () => {
      if (grupo.open && grupo.dataset.renderizados === undefined) {
        renderizarContenidoGrupoInventario(grupo, ejemplares);
      }
    });
    fragmento.appendChild(grupo);
  }

  listaInventario.replaceChildren(fragmento);
}

async function cargarEjemplaresInventario() {
  const idSolicitud = ++solicitudInventario;
  const libroId = selectorLibroInventario.value;
  if (!libroId) {
    libroSeleccionado = null;
    ejemplaresInventario = [];
    detalleInventario.hidden = true;
    return;
  }
  const libro = librosInventario.find((item) => item.id === libroId);
  if (!libro) return;
  libroSeleccionado = libro;
  detalleInventario.hidden = false;
  listaInventario.replaceChildren(elementoInventario("p", "estado-carga", "Cargando ejemplares..."));
  try {
    const datos = await peticionInventario(`/api/libros/${encodeURIComponent(libroId)}/ejemplares`);
    if (idSolicitud !== solicitudInventario) return;
    if (!Array.isArray(datos.ejemplares)) throw new Error("La respuesta de inventario no es válida.");
    ejemplaresInventario = datos.ejemplares;
    document.getElementById("inventario-titulo").textContent = libro.titulo;
    document.getElementById("inventario-autor").textContent = libro.autor;
    document.getElementById("inventario-stock-total").textContent = String(datos.stockTotal ?? libro.stockTotal ?? 0);
    document.getElementById("inventario-stock-desglose").textContent =
      `${datos.stockDisponible ?? 0} disponibles · ${datos.stockReservado ?? 0} reservados · ${datos.stockPrestado ?? 0} prestados · ${datos.stockMantenimiento ?? 0} en mantenimiento`;
    document.getElementById("inventario-stock-objetivo").value = String(datos.stockTotal ?? libro.stockTotal ?? 0);
    actualizarResumenIngresoEjemplares();
    renderizarEjemplaresInventario();
    mostrarMensajeInventario("");
  } catch (error) {
    if (idSolicitud !== solicitudInventario) return;
    mostrarMensajeInventario(error.message, "error");
    listaInventario.replaceChildren(elementoInventario("p", "inventario-vacio", "No se pudo cargar el inventario."));
  }
}

async function cambiarEstadoEjemplar(ejemplar, nuevoEstado, boton) {
  const etiqueta = ETIQUETAS_INVENTARIO[nuevoEstado];
  const confirmacion = nuevoEstado === "RETIRED"
    ? `¿Confirmás retirar definitivamente el ejemplar ${ejemplar.codigoInventario}? Se conservará su registro histórico.`
    : `¿Confirmás cambiar el estado de ${ejemplar.codigoInventario} a "${etiqueta}"?`;
  if (!window.confirm(confirmacion)) return;
  boton.disabled = true;
  try {
    await peticionInventario(`/api/ejemplares/${encodeURIComponent(ejemplar.id)}/estado`, {
      method: "PATCH",
      body: JSON.stringify({ estado: nuevoEstado }),
    });
    mostrarMensajeInventario(`El ejemplar ${ejemplar.codigoInventario} ahora figura como "${etiqueta}".`, "exito");
    await recargarInventario();
  } catch (error) {
    mostrarMensajeInventario(error.message, "error");
    boton.disabled = false;
  }
}

function actualizarResumenIngresoEjemplares() {
  const actual = Number(document.getElementById("inventario-stock-total").textContent) || 0;
  const cantidad = Number(cantidadIngresoEjemplares.value);
  const valido = Number.isInteger(cantidad) && cantidad > 0 && actual + cantidad <= 5000;
  resumenIngresoEjemplares.textContent = valido
    ? `El stock pasará de ${actual} a ${actual + cantidad} ejemplares. Todos los nuevos ejemplares ingresarán como disponibles.`
    : "La cantidad debe ser un entero mayor que cero y el stock final no puede superar 5000.";
  resumenIngresoEjemplares.classList.toggle("inventario-ingreso-error", !valido);
}

async function registrarIngresoEjemplares(evento) {
  evento.preventDefault();
  if (!libroSeleccionado || cargandoInventario || !formularioIngresoEjemplares.reportValidity()) return;
  const cantidad = Number(cantidadIngresoEjemplares.value);
  const actual = Number(document.getElementById("inventario-stock-total").textContent);
  const nuevoTotal = actual + cantidad;
  if (!Number.isInteger(cantidad) || cantidad < 1 || nuevoTotal > 5000) {
    mostrarMensajeInventario("La cantidad ingresada no es válida o supera el máximo de 5000 ejemplares.", "error");
    return;
  }
  if (!window.confirm(`Vas a registrar ${cantidad} ejemplares nuevos de "${libroSeleccionado.titulo}". El stock pasará de ${actual} a ${nuevoTotal}. Se crearán códigos correlativos y quedarán disponibles. ¿Continuar?`)) return;
  const boton = formularioIngresoEjemplares.querySelector('button[type="submit"]');
  cargandoInventario = true;
  boton.disabled = true;
  boton.textContent = "Registrando…";
  try {
    const resultado = await peticionInventario(`/api/libros/${encodeURIComponent(libroSeleccionado.id)}/stock`, {
      method: "PUT",
      body: JSON.stringify({ cantidad: nuevoTotal }),
    });
    cantidadIngresoEjemplares.value = "1";
    await recargarInventario();
    mostrarMensajeInventario(`Ingreso registrado: ${resultado.agregados} ejemplares agregados. El stock ahora es de ${resultado.total}.`, "exito");
    actualizarResumenIngresoEjemplares();
  } catch (error) {
    mostrarMensajeInventario(error.message, "error");
  } finally {
    cargandoInventario = false;
    boton.disabled = false;
    boton.textContent = "Registrar ingreso";
  }
}

async function guardarStockInventario(evento) {
  evento.preventDefault();
  if (!libroSeleccionado || cargandoInventario) return;
  if (!formularioStock.reportValidity()) return;
  const cantidad = Number(document.getElementById("inventario-stock-objetivo").value);
  if (!Number.isInteger(cantidad) || cantidad < 0 || cantidad > 5000) {
    mostrarMensajeInventario("El stock debe ser un entero entre 0 y 5000.", "error");
    return;
  }
  const actual = Number(document.getElementById("inventario-stock-total").textContent);
  if (cantidad < actual && !window.confirm("Solo se retirarán ejemplares disponibles. Los ejemplares prestados, reservados o en mantenimiento no se eliminarán. ¿Continuar?")) return;
  const boton = formularioStock.querySelector('button[type="submit"]');
  cargandoInventario = true;
  boton.disabled = true;
  boton.textContent = "Guardando…";
  try {
    const resultado = await peticionInventario(`/api/libros/${encodeURIComponent(libroSeleccionado.id)}/stock`, {
      method: "PUT",
      body: JSON.stringify({ cantidad }),
    });
    mostrarMensajeInventario(
      `${resultado.mensaje} Agregados: ${resultado.agregados}. Retirados: ${resultado.retirados}.`,
      "exito",
    );
    await recargarInventario();
  } catch (error) {
    mostrarMensajeInventario(error.message, "error");
  } finally {
    cargandoInventario = false;
    boton.disabled = false;
    boton.textContent = "Guardar stock";
  }
}

async function recargarInventario() {
  await cargarLibrosInventario();
  if (libroSeleccionado) {
    selectorLibroInventario.value = libroSeleccionado.id;
    await cargarEjemplaresInventario();
  }
}

async function iniciarInventarioAdmin() {
  const usuario = await obtenerPerfil();
  if (!usuario || usuario.role !== "ADMIN") {
    mostrarMensajeInventario("Esta sección es exclusiva para administradores.", "error");
    detalleInventario.hidden = true;
    window.setTimeout(() => window.location.replace(usuario ? "index.html" : "login.html"), 1600);
    return;
  }
  try {
    await cargarLibrosInventario();
    const params = new URLSearchParams(window.location.search);
    const libroId = params.get("libro");
    if (libroId && librosInventario.some((libro) => libro.id === libroId)) {
      selectorLibroInventario.value = libroId;
      await cargarEjemplaresInventario();
    }
  } catch (error) {
    mostrarMensajeInventario(error.message, "error");
  }
}

selectorLibroInventario.addEventListener("change", () => {
  renderizarSelectorLibrosInventario();
  cargarEjemplaresInventario();
});
busquedaLibroInventario.addEventListener("input", () => {
  paginaLibrosInventario = 1;
  renderizarSelectorLibrosInventario();
});
botonPaginaAnterior.addEventListener("click", () => {
  if (paginaLibrosInventario <= 1) return;
  paginaLibrosInventario -= 1;
  renderizarSelectorLibrosInventario();
  gridLibrosInventario.scrollIntoView({ behavior: "smooth", block: "start" });
});
botonPaginaSiguiente.addEventListener("click", () => {
  paginaLibrosInventario += 1;
  renderizarSelectorLibrosInventario();
  gridLibrosInventario.scrollIntoView({ behavior: "smooth", block: "start" });
});
filtroInventario.addEventListener("change", renderizarEjemplaresInventario);
formularioStock.addEventListener("submit", guardarStockInventario);
formularioIngresoEjemplares.addEventListener("submit", registrarIngresoEjemplares);
cantidadIngresoEjemplares.addEventListener("input", actualizarResumenIngresoEjemplares);
document.getElementById("inventario-actualizar").addEventListener("click", async () => {
  try {
    await recargarInventario();
    mostrarMensajeInventario("Inventario actualizado.", "exito");
  } catch (error) {
    mostrarMensajeInventario(error.message, "error");
  }
});

iniciarInventarioAdmin();
