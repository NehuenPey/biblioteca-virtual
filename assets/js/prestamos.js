const contenedorPrestamos = document.getElementById("contenedor-prestamos");
const mensajePrestamos = document.getElementById("mensaje-prestamos");

const ESTADOS_PRESTAMO = {
  PENDING: "Pendiente de aprobación",
  APPROVED: "Aprobado · Pendiente de retiro",
  ACTIVE: "En préstamo",
  OVERDUE: "Vencido",
  RETURNED: "Devuelto",
  REJECTED: "Rechazado",
  CANCELLED: "Cancelado",
};

function crearElementoPrestamo(etiqueta, clase, texto) {
  const elemento = document.createElement(etiqueta);
  if (clase) elemento.classList.add(...clase.split(/\s+/).filter(Boolean));
  if (texto !== undefined && texto !== null) elemento.textContent = texto;
  return elemento;
}

function formatearFecha(fecha) {
  if (!fecha) return "No registrada";
  const valor = new Date(fecha);
  if (Number.isNaN(valor.getTime())) return "No disponible";

  return new Intl.DateTimeFormat("es-AR", {
    dateStyle: "short",
    timeStyle: "short",
  }).format(valor);
}

function obtenerClaseEstado(estado) {
  const clases = {
    PENDING: "pendiente",
    APPROVED: "aprobado",
    ACTIVE: "activo",
    OVERDUE: "vencido",
    RETURNED: "devuelto",
    REJECTED: "rechazado",
    CANCELLED: "cancelado",
  };
  return clases[estado] || "desconocido";
}

function mostrarMensajePrestamos(mensaje, tipo = "") {
  if (!mensajePrestamos) return;
  mensajePrestamos.textContent = mensaje;
  mensajePrestamos.className = "mensaje-prestamos";
  if (tipo) mensajePrestamos.classList.add(`mensaje-prestamos-${tipo}`);
}

function agruparPrestamosPorLibro(prestamos) {
  const grupos = new Map();

  prestamos.forEach((prestamo) => {
    const libro = prestamo.bookCopy?.book;
    if (!libro) return;

    const clave = libro.id || prestamo.bookCopyId || prestamo.id;

    if (!grupos.has(clave)) {
      grupos.set(clave, {
        libro,
        prestamos: [],
      });
    }

    grupos.get(clave).prestamos.push(prestamo);
  });

  return [...grupos.values()];
}

function crearDatoPrestamo(etiqueta, valor) {
  const dato = crearElementoPrestamo("p", "ficha-dato");
  dato.append(
    crearElementoPrestamo("strong", null, `${etiqueta}: `),
    document.createTextNode(valor || "No registrada"),
  );
  return dato;
}

function crearRegistroHistorial(prestamo, indice) {
  const registro = crearElementoPrestamo("li", "historial-registro");
  const encabezado = crearElementoPrestamo("div", "historial-encabezado");

  const estado = crearElementoPrestamo(
    "span",
    `estado-reserva estado-${obtenerClaseEstado(prestamo.estado)}`,
    ESTADOS_PRESTAMO[prestamo.estado] || "Estado desconocido",
  );
  const numero = crearElementoPrestamo("strong", null, `Solicitud ${indice + 1}`);
  encabezado.append(numero, estado);

  const datos = crearElementoPrestamo("div", "ficha-datos");
  datos.append(
    crearDatoPrestamo("Solicitado", formatearFecha(prestamo.fechaSolicitud)),
    crearDatoPrestamo("Ejemplar", prestamo.bookCopy?.codigoInventario),
    crearDatoPrestamo("Retirado", formatearFecha(prestamo.fechaPrestamo)),
    crearDatoPrestamo("Vencimiento", formatearFecha(prestamo.fechaVencimiento)),
    crearDatoPrestamo("Devuelto", formatearFecha(prestamo.fechaDevolucion)),
  );

  registro.append(encabezado, datos);
  return registro;
}


function cerrarModalHistorial() {
  const modal = document.getElementById("modal-historial-prestamo");
  if (modal?.open) modal.close();
}

function abrirModalHistorial(grupo) {
  document.getElementById("modal-historial-prestamo")?.remove();

  const modal = document.createElement("dialog");
  modal.id = "modal-historial-prestamo";
  modal.className = "modal-historial";
  modal.setAttribute("aria-labelledby", "modal-historial-titulo");

  const panel = crearElementoPrestamo("section", "modal-historial-panel");
  const encabezado = crearElementoPrestamo("header", "modal-historial-encabezado");
  const titulo = crearElementoPrestamo("h2", null, grupo.libro.titulo || "Ficha del libro");
  titulo.id = "modal-historial-titulo";
  const cerrar = crearElementoPrestamo("button", "modal-historial-cerrar", "Cerrar");
  cerrar.type = "button";
  cerrar.addEventListener("click", cerrarModalHistorial);
  encabezado.append(titulo, cerrar);

  const datosLibro = crearElementoPrestamo("div", "modal-historial-libro");
  datosLibro.append(
    crearDatoPrestamo("Autor", grupo.libro.autor),
    crearDatoPrestamo("Editorial", grupo.libro.editorial),
    crearDatoPrestamo("ISBN", grupo.libro.isbn),
  );

  const resumen = crearElementoPrestamo(
    "p",
    "resumen-historial",
    `${grupo.prestamos.length} solicitud(es) · ${grupo.prestamos.filter(p => p.fechaPrestamo).length} retiro(s) · ${grupo.prestamos.filter(p => p.fechaDevolucion).length} devolución(es)`,
  );
  const tituloHistorial = crearElementoPrestamo("h3", null, "Historial de movimientos");
  const lista = document.createElement("ol");
  lista.className = "historial-lista";

  [...grupo.prestamos].reverse().forEach((prestamo, indice) => {
    lista.appendChild(crearRegistroHistorial(prestamo, indice));
  });

  panel.append(encabezado, datosLibro, resumen, tituloHistorial, lista);
  modal.appendChild(panel);
  modal.addEventListener("click", (evento) => {
    if (evento.target === modal) cerrarModalHistorial();
  });
  document.body.appendChild(modal);
  modal.showModal();
}

function crearTarjetaLibro(grupo) {
  const { libro, prestamos } = grupo;
  const tarjeta = crearElementoPrestamo("article", "tarjeta-prestamo");
  const portada = crearElementoPrestamo("div", "portada-prestamo");
  const imagen = document.createElement("img");

  if (
    typeof libro.portada === "string" &&
    (libro.portada.startsWith("/assets/img/") || libro.portada.startsWith("https://"))
  ) {
    imagen.src = libro.portada;
  }
  imagen.alt = `Portada de ${libro.titulo || "libro"}`;
  imagen.loading = "lazy";
  imagen.decoding = "async";
  imagen.addEventListener("error", () => {
    imagen.remove();
    portada.appendChild(crearElementoPrestamo("span", "portada-sin-imagen", "Portada no disponible"));
  }, { once: true });
  portada.appendChild(imagen);

  const informacion = crearElementoPrestamo("div", "informacion-prestamo");
  const titulo = crearElementoPrestamo("h2", null, libro.titulo || "Libro sin título");
  const autor = crearElementoPrestamo("p", "autor", libro.autor || "Autor no disponible");

  const cantidadSolicitudes = prestamos.length;
  const cantidadRetiros = prestamos.filter((p) => Boolean(p.fechaPrestamo)).length;
  const cantidadDevoluciones = prestamos.filter((p) => Boolean(p.fechaDevolucion)).length;

  const resumen = crearElementoPrestamo("p", "resumen-historial");
  resumen.textContent =
    `${cantidadSolicitudes} solicitud(es) · ${cantidadRetiros} retiro(s) · ${cantidadDevoluciones} devolución(es)`;

  const ultimoPrestamo = prestamos[0];
  const estadoActual = crearElementoPrestamo(
    "span",
    `estado-reserva estado-${obtenerClaseEstado(ultimoPrestamo.estado)}`,
    ESTADOS_PRESTAMO[ultimoPrestamo.estado] || "Estado desconocido",
  );

  const enlace = crearElementoPrestamo("a", "boton-ver-libro", "Ver libro");
  enlace.href = `libro.html?id=${encodeURIComponent(libro.id)}`;

  const botonFicha = crearElementoPrestamo(
    "button",
    "boton-ficha-historial",
    "Ver ficha técnica e historial",
  );
  botonFicha.type = "button";
  botonFicha.addEventListener("click", () => abrirModalHistorial(grupo));

  const acciones = crearElementoPrestamo("div", "acciones-prestamo");
  acciones.appendChild(enlace);

  if (ultimoPrestamo.estado === "APPROVED") {
    const botonCancelar = crearElementoPrestamo(
      "button",
      "boton-cancelar-prestamo",
      "Cancelar solicitud",
    );
    botonCancelar.type = "button";
    botonCancelar.addEventListener("click", () => {
      cancelarPrestamo(ultimoPrestamo.id, botonCancelar);
    });
    acciones.appendChild(botonCancelar);
  }

  informacion.append(estadoActual, titulo, autor, resumen, botonFicha, acciones);
  tarjeta.append(portada, informacion);
  return tarjeta;
}

function renderizarPrestamos(prestamos) {
  const grupos = agruparPrestamosPorLibro(prestamos);

  if (grupos.length === 0) {
    const vacio = crearElementoPrestamo("div", "sin-prestamos");
    vacio.append(
      crearElementoPrestamo("h2", null, "Todavía no tenés libros registrados"),
      crearElementoPrestamo(
        "p",
        null,
        "Cuando solicites un libro, vas a poder consultar acá su estado y todo tu historial.",
      ),
    );
    const enlace = crearElementoPrestamo("a", "boton-catalogo", "Explorar catálogo");
    enlace.href = "catalogo.html";
    vacio.appendChild(enlace);
    contenedorPrestamos.replaceChildren(vacio);
    return 0;
  }

  const fragmento = document.createDocumentFragment();
  grupos.forEach((grupo) => fragmento.appendChild(crearTarjetaLibro(grupo)));
  contenedorPrestamos.replaceChildren(fragmento);
  return grupos.length;
}

function actualizarResumenPrestamos(cantidad) {
  const contadorResumen = document.getElementById("contador-resumen");
  if (contadorResumen) contadorResumen.textContent = String(cantidad);
}

async function cancelarPrestamo(prestamoId, boton) {
  const confirmar = window.confirm(
    "¿Estás seguro de que querés cancelar esta solicitud? El movimiento quedará guardado en tu historial.",
  );
  if (!confirmar) return;

  const token = obtenerToken();
  if (!token) {
    window.location.href = "login.html";
    return;
  }

  boton.disabled = true;
  boton.textContent = "Cancelando...";
  mostrarMensajePrestamos("Estamos cancelando la solicitud…");

  try {
    const respuesta = await fetch(
      `/api/prestamos/${encodeURIComponent(prestamoId)}/cancelar`,
      {
        method: "PATCH",
        headers: { Authorization: `Bearer ${token}` },
      },
    );
    const datos = await respuesta.json().catch(() => ({}));

    if (respuesta.status === 401) {
      cerrarSesion();
      throw new Error("Tu sesión expiró. Iniciá sesión nuevamente.");
    }
    if (!respuesta.ok) {
      throw new Error(datos.error || "No se pudo cancelar la solicitud.");
    }

    await cargarMisPrestamos();
    mostrarMensajePrestamos(
      datos.mensaje || "Solicitud cancelada. El movimiento quedó registrado en tu historial.",
      "exito",
    );
  } catch (error) {
    console.error("Error al cancelar el préstamo:", error);
    mostrarMensajePrestamos(error.message || "No se pudo cancelar la solicitud.", "error");
    boton.disabled = false;
    boton.textContent = "Cancelar solicitud";
  }
}

async function cargarMisPrestamos() {
  const token = obtenerToken();

  if (!token) {
    contenedorPrestamos.replaceChildren();
    const contenedor = crearElementoPrestamo("div", "sin-prestamos");
    const titulo = crearElementoPrestamo(
      "h2",
      null,
      "Iniciá sesión para consultar tus préstamos",
    );
    const enlace = crearElementoPrestamo("a", null, "Ingresar");
    enlace.href = "login.html";
    contenedor.append(titulo, enlace);
    contenedorPrestamos.appendChild(contenedor);
    actualizarResumenPrestamos(0);
    return;
  }

  const respuesta = await fetch("/api/prestamos/mis-prestamos", {
    headers: { Authorization: `Bearer ${token}` },
  });
  const datos = await respuesta.json().catch(() => ({}));

  if (respuesta.status === 401 || respuesta.status === 403) {
    cerrarSesion();
    throw new Error("Tu sesión expiró o no tenés permisos para consultar estos préstamos.");
  }
  if (!respuesta.ok) {
    throw new Error(datos.error || "No se pudieron consultar tus préstamos.");
  }
  if (!Array.isArray(datos.prestamos)) {
    throw new Error("La respuesta de préstamos no es válida.");
  }

  const cantidadLibros = renderizarPrestamos(datos.prestamos);
  actualizarResumenPrestamos(cantidadLibros);
  return cantidadLibros;
}

async function iniciarPrestamos() {
  if (!contenedorPrestamos) return;

  const usuario = await obtenerPerfil();
  if (usuario?.role === "ADMIN") {
    window.location.replace("admin-prestamos.html");
    return;
  }

  contenedorPrestamos.replaceChildren(
    crearElementoPrestamo("p", "estado-carga", "Cargando tus préstamos..."),
  );

  try {
    await cargarMisPrestamos();
  } catch (error) {
    console.error("No se pudieron cargar los préstamos:", error);
    contenedorPrestamos.replaceChildren(
      crearElementoPrestamo(
        "p",
        "estado-error",
        error.message || "Ocurrió un error al cargar tus préstamos.",
      ),
    );
    actualizarResumenPrestamos(0);
  }
}

iniciarPrestamos();
