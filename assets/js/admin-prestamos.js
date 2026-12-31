const contenedorAdminPrestamos = document.getElementById(
  "lista-admin-prestamos",
);
const filtroEstadoPrestamo = document.getElementById("filtro-estado-prestamo");
const mensajeAdminPrestamos = document.getElementById(
  "mensaje-admin-prestamos",
);

const ETIQUETAS_ESTADO_ADMIN = {
  PENDING: "Pendiente de aprobación",
  APPROVED: "Aprobado · Pendiente de retiro",
  ACTIVE: "En préstamo",
  OVERDUE: "Vencido",
  RETURNED: "Devuelto",
  REJECTED: "Rechazado",
  CANCELLED: "Cancelado",
};

let prestamosAdmin = [];
let paginaAdmin = 1;
let totalPrestamosAdmin = 0;
let totalPaginasAdmin = 1;
let solicitudCargaAdmin = 0;
const PRESTAMOS_POR_PAGINA = 6;

function crearElementoAdmin(etiqueta, clase, texto) {
  const elemento = document.createElement(etiqueta);

  if (clase) {
    elemento.classList.add(...clase.split(/\s+/).filter(Boolean));
  }
  if (texto !== undefined && texto !== null) elemento.textContent = texto;

  return elemento;
}

function formatearFechaAdmin(fecha) {
  if (!fecha) return "—";

  const valor = new Date(fecha);

  if (Number.isNaN(valor.getTime())) return "—";

  return new Intl.DateTimeFormat("es-AR", {
    dateStyle: "short",
    timeStyle: "short",
  }).format(valor);
}

function mostrarMensajeAdmin(mensaje, tipo = "") {
  mensajeAdminPrestamos.textContent = mensaje;
  mensajeAdminPrestamos.className = "admin-mensaje";

  if (tipo) mensajeAdminPrestamos.classList.add(`admin-mensaje-${tipo}`);
}

function crearDatoAdmin(etiqueta, valor) {
  const dato = crearElementoAdmin("p", "admin-dato");
  dato.append(
    crearElementoAdmin("strong", null, `${etiqueta}: `),
    document.createTextNode(valor || "—"),
  );
  return dato;
}

function crearBotonAccion(texto, clase, accion) {
  const boton = crearElementoAdmin("button", clase, texto);
  boton.type = "button";
  boton.addEventListener("click", () => accion(boton));
  return boton;
}

function crearTarjetaPrestamoAdmin(prestamo) {
  const tarjeta = crearElementoAdmin("article", "admin-tarjeta");
  tarjeta.setAttribute("aria-label", `Préstamo de ${prestamo.bookCopy?.book?.titulo || "libro no disponible"}`);
  const libro = prestamo.bookCopy?.book;
  const usuario = prestamo.user;

  const encabezado = crearElementoAdmin("div", "admin-tarjeta-encabezado");
  encabezado.append(
    crearElementoAdmin("h2", null, libro?.titulo || "Libro no disponible"),
    crearElementoAdmin(
      "span",
      `admin-estado admin-estado-${String(prestamo.estado).toLowerCase()}`,
      ETIQUETAS_ESTADO_ADMIN[prestamo.estado] || "Estado desconocido",
    ),
  );

  const datos = crearElementoAdmin("div", "admin-datos");
  datos.append(
    crearDatoAdmin(
      "Lector",
      usuario ? `${usuario.nombre} ${usuario.apellido}` : "No disponible",
    ),
    crearDatoAdmin("Email", usuario?.email),
    crearDatoAdmin("Autor", libro?.autor),
    crearDatoAdmin("Inventario", prestamo.bookCopy?.codigoInventario),
    crearDatoAdmin("Solicitud", formatearFechaAdmin(prestamo.fechaSolicitud)),
    crearDatoAdmin("Entrega", formatearFechaAdmin(prestamo.fechaPrestamo)),
    crearDatoAdmin(
      "Vencimiento",
      formatearFechaAdmin(prestamo.fechaVencimiento),
    ),
    crearDatoAdmin("Devolución", formatearFechaAdmin(prestamo.fechaDevolucion)),
  );

  const acciones = crearElementoAdmin("div", "admin-acciones");

  if (prestamo.estado === "APPROVED") {
    acciones.appendChild(
      crearBotonAccion("Registrar entrega", "admin-boton-principal", (boton) =>
        ejecutarAccionAdmin(prestamo.id, "entregar", boton),
      ),
    );
  }

  if (prestamo.estado === "ACTIVE" || prestamo.estado === "OVERDUE") {
    acciones.appendChild(
      crearBotonAccion("Registrar devolución", "admin-boton-principal", (boton) =>
        ejecutarAccionAdmin(prestamo.id, "devolver", boton),
      ),
    );
  }

  // Compatibilidad con solicitudes antiguas anteriores a la aprobación automática.
  if (prestamo.estado === "PENDING") {
    acciones.append(
      crearBotonAccion("Aprobar", "admin-boton-principal", (boton) =>
        ejecutarAccionAdmin(prestamo.id, "aprobar", boton),
      ),
      crearBotonAccion("Rechazar", "admin-boton-peligro", (boton) =>
        ejecutarAccionAdmin(prestamo.id, "rechazar", boton),
      ),
    );
  }

  if (acciones.childElementCount === 0) {
    acciones.appendChild(
      crearElementoAdmin(
        "span",
        "admin-sin-acciones",
        "No hay acciones pendientes.",
      ),
    );
  }

  tarjeta.append(encabezado, datos, acciones);
  return tarjeta;
}

function renderizarPrestamosAdmin() {
  if (prestamosAdmin.length === 0) {
    contenedorAdminPrestamos.replaceChildren(
      crearElementoAdmin(
        "p",
        "admin-vacio",
        "No hay préstamos para el filtro seleccionado.",
      ),
    );
    return;
  }

  const fragmento = document.createDocumentFragment();
  prestamosAdmin.forEach((prestamo) => {
    fragmento.appendChild(crearTarjetaPrestamoAdmin(prestamo));
  });

  if (totalPaginasAdmin > 1) {
    const paginacion = crearElementoAdmin("nav", "admin-paginacion");
    paginacion.setAttribute("aria-label", "Paginación de préstamos");

    const anterior = crearElementoAdmin("button", "admin-paginacion-flecha", "‹");
    anterior.type = "button";
    anterior.disabled = paginaAdmin === 1;
    anterior.setAttribute("aria-label", "Ver préstamos anteriores");
    anterior.addEventListener("click", () => {
      paginaAdmin -= 1;
      cargarPrestamosAdmin();
    });

    const indicador = crearElementoAdmin(
      "span",
      "admin-paginacion-indicador",
      `Página ${paginaAdmin} de ${totalPaginasAdmin} · ${totalPrestamosAdmin} préstamos`,
    );

    const siguiente = crearElementoAdmin("button", "admin-paginacion-flecha", "›");
    siguiente.type = "button";
    siguiente.disabled = paginaAdmin === totalPaginasAdmin;
    siguiente.setAttribute("aria-label", "Ver siguientes préstamos");
    siguiente.addEventListener("click", () => {
      paginaAdmin += 1;
      cargarPrestamosAdmin();
    });

    paginacion.append(anterior, indicador, siguiente);
    fragmento.appendChild(paginacion);
  }

  contenedorAdminPrestamos.replaceChildren(fragmento);
}

async function cargarPrestamosAdmin(mensajeFinal = "") {
  const idSolicitud = ++solicitudCargaAdmin;
  const token = obtenerToken();

  if (!token) {
    window.location.replace("login.html");
    return;
  }

  contenedorAdminPrestamos.replaceChildren(
    crearElementoAdmin("p", "estado-carga", "Cargando préstamos..."),
  );

  try {
    const parametros = new URLSearchParams({
      page: String(paginaAdmin),
      limit: String(PRESTAMOS_POR_PAGINA),
    });
    if (filtroEstadoPrestamo.value) {
      parametros.set("estado", filtroEstadoPrestamo.value);
    }

    const respuesta = await fetch(`/api/prestamos?${parametros.toString()}`, {
      headers: {
        Authorization: `Bearer ${token}`,
      },
    });

    const datos = await respuesta.json();
    if (idSolicitud !== solicitudCargaAdmin) return;

    if (respuesta.status === 401) {
      cerrarSesion();
      window.location.replace("login.html");
      return;
    }

    if (respuesta.status === 403) {
      mostrarMensajeAdmin(
        "No tenés permisos para acceder a esta sección.",
        "error",
      );
      contenedorAdminPrestamos.replaceChildren();
      return;
    }

    if (!respuesta.ok) {
      throw new Error(datos.error || "No se pudieron cargar los préstamos.");
    }

    if (!Array.isArray(datos.prestamos)) {
      throw new Error("La respuesta del servidor no es válida.");
    }

    prestamosAdmin = datos.prestamos;
    totalPrestamosAdmin = datos.total;
    totalPaginasAdmin = datos.totalPages || 1;
    paginaAdmin = datos.page || paginaAdmin;
    renderizarPrestamosAdmin();
    mostrarMensajeAdmin(
      mensajeFinal || `Se encontraron ${totalPrestamosAdmin} préstamos.`,
      mensajeFinal ? "exito" : "",
    );
  } catch (error) {
    if (idSolicitud !== solicitudCargaAdmin) return;
    console.error("Error al cargar préstamos administrativos:", error);
    mostrarMensajeAdmin(
      error.message || "No se pudieron cargar los préstamos.",
      "error",
    );
    contenedorAdminPrestamos.replaceChildren();
  }
}

async function ejecutarAccionAdmin(prestamoId, accion, boton) {
  const textos = {
    entregar: "¿Confirmás que entregaste físicamente este ejemplar al lector?",
    devolver: "¿Confirmás que recibiste la devolución de este ejemplar?",
    aprobar: "¿Querés aprobar esta solicitud pendiente?",
    rechazar: "¿Querés rechazar esta solicitud pendiente?",
  };

  if (!window.confirm(textos[accion])) return;

  const token = obtenerToken();

  if (!token) {
    window.location.replace("login.html");
    return;
  }

  const textoOriginal = boton?.textContent || "";
  if (boton) {
    boton.disabled = true;
    boton.setAttribute("aria-busy", "true");
    boton.textContent = "Procesando...";
  }
  mostrarMensajeAdmin("Registrando operación...");

  try {
    const respuesta = await fetch(
      `/api/prestamos/${encodeURIComponent(prestamoId)}/${accion}`,
      {
        method: "PATCH",
        headers: {
          Authorization: `Bearer ${token}`,
        },
      },
    );

    const datos = await respuesta.json().catch(() => ({}));

    if (respuesta.status === 401) {
      cerrarSesion();
      window.location.replace("login.html");
      return;
    }

    if (respuesta.status === 403) {
      throw new Error("Tu cuenta no tiene permisos para realizar esta operación.");
    }

    if (!respuesta.ok) {
      throw new Error(datos.error || "No se pudo completar la operación.");
    }

    await cargarPrestamosAdmin(
      datos.mensaje || "Operación registrada correctamente.",
    );
  } catch (error) {
    console.error("Error en la operación administrativa:", error);
    mostrarMensajeAdmin(
      error.message || "No se pudo completar la operación.",
      "error",
    );
    if (boton) {
      boton.disabled = false;
      boton.removeAttribute("aria-busy");
      boton.textContent = textoOriginal || "Reintentar";
    }
  }
}

filtroEstadoPrestamo.addEventListener("change", () => {
  paginaAdmin = 1;
  cargarPrestamosAdmin();
});
document
  .getElementById("actualizar-prestamos")
  .addEventListener("click", () => cargarPrestamosAdmin());

async function iniciarPanelAdmin() {
  const usuario = await obtenerPerfil();

  if (!usuario || usuario.role !== "ADMIN") {
    mostrarMensajeAdmin(
      "Esta sección es exclusiva para administradores.",
      "error",
    );
    contenedorAdminPrestamos.replaceChildren();
    window.setTimeout(() => {
      window.location.replace(usuario ? "index.html" : "login.html");
    }, 1800);
    return;
  }

  await cargarPrestamosAdmin();
}

iniciarPanelAdmin();
