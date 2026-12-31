const mensajeDashboard = document.getElementById("dashboard-mensaje");
const botonActualizarDashboard = document.getElementById("actualizar-estadisticas");
let paginaResenasActual = 1;
let paginaActividadActual = 1;
let paginaGenerosActual = 1;
let paginaPopularesActual = 1;
let solicitudDashboardActual = 0;

function elementoDashboard(etiqueta, clase, texto) {
  const elemento = document.createElement(etiqueta);
  if (clase) elemento.className = clase;
  if (texto !== undefined && texto !== null) elemento.textContent = texto;
  return elemento;
}

function formatearFechaDashboard(fecha) {
  const valor = new Date(fecha);
  if (Number.isNaN(valor.getTime())) return "Fecha no disponible";
  return new Intl.DateTimeFormat("es-AR", { dateStyle: "medium", timeStyle: "short" }).format(valor);
}

function mostrarMensajeDashboard(texto, error = false) {
  mensajeDashboard.textContent = texto;
  mensajeDashboard.className = error ? "dashboard-mensaje dashboard-mensaje-error" : "dashboard-mensaje";
}

function crearCarruselDashboard(contenedor, claseTrack) {
  contenedor.replaceChildren();
  const anterior = elementoDashboard("button", "dashboard-flecha dashboard-flecha-anterior", "‹");
  anterior.type = "button";
  anterior.setAttribute("aria-label", "Ver elementos anteriores");
  const siguiente = elementoDashboard("button", "dashboard-flecha dashboard-flecha-siguiente", "›");
  siguiente.type = "button";
  siguiente.setAttribute("aria-label", "Ver más elementos");
  const track = elementoDashboard("div", "dashboard-carrusel-track " + claseTrack);
  anterior.addEventListener("click", () => track.scrollBy({ left: -Math.max(220, track.clientWidth * 0.8), behavior: "smooth" }));
  siguiente.addEventListener("click", () => track.scrollBy({ left: Math.max(220, track.clientWidth * 0.8), behavior: "smooth" }));
  contenedor.append(anterior, track, siguiente);
  track.actualizarFlechas = () => {
    const hayDesborde = track.scrollWidth > track.clientWidth + 2;
    anterior.hidden = !hayDesborde;
    siguiente.hidden = !hayDesborde;
  };
  track.addEventListener("scroll", track.actualizarFlechas);
  if ("ResizeObserver" in window) {
    const observador = new ResizeObserver(track.actualizarFlechas);
    observador.observe(track);
  }
  return track;
}

function renderizarPaginacion(contenedor, pagina, totalPaginas, alCambiar) {
  contenedor.replaceChildren();
  if (totalPaginas <= 1) return;
  const anterior = elementoDashboard("button", "dashboard-pagina", "‹ Anterior");
  anterior.type = "button";
  anterior.disabled = pagina <= 1;
  anterior.addEventListener("click", () => alCambiar(pagina - 1));
  const indicador = elementoDashboard("span", "dashboard-pagina-indicador", "Página " + pagina + " de " + totalPaginas);
  const siguiente = elementoDashboard("button", "dashboard-pagina", "Siguiente ›");
  siguiente.type = "button";
  siguiente.disabled = pagina >= totalPaginas;
  siguiente.addEventListener("click", () => alCambiar(pagina + 1));
  contenedor.append(anterior, indicador, siguiente);
}

function renderizarIndicadores(datos) {
  const valores = {
    "stat-libros": datos.totalLibros,
    "stat-disponibles": datos.ejemplaresDisponibles,
    "stat-ejemplares-total": datos.totalEjemplares + " ejemplares en total",
    "stat-activos": datos.prestamosActivos,
    "stat-vencidos": datos.prestamosVencidos,
    "stat-usuarios": datos.usuariosRegistrados,
    "stat-resenas": datos.totalResenas,
  };
  Object.entries(valores).forEach(([id, valor]) => {
    const elemento = document.getElementById(id);
    if (elemento) elemento.textContent = String(valor ?? 0);
  });
}

function renderizarPrestamosMensuales(meses) {
  const contenedor = document.getElementById("grafico-prestamos");
  const track = crearCarruselDashboard(contenedor, "dashboard-track-meses");
  const maximo = Math.max(1, ...meses.map((mes) => mes.total));
  meses.forEach((mes) => {
    const columna = elementoDashboard("div", "dashboard-barra-mes dashboard-mes-card");
    columna.appendChild(elementoDashboard("strong", "", String(mes.total)));
    const fondo = elementoDashboard("div", "dashboard-barra-fondo");
    const barra = elementoDashboard("div", "dashboard-barra-valor");
    barra.style.height = (mes.total === 0 ? 0 : Math.max(5, (mes.total / maximo) * 100)) + "%";
    barra.setAttribute("aria-label", mes.total + " préstamos");
    fondo.appendChild(barra);
    columna.append(fondo, elementoDashboard("small", "", mes.mes));
    track.appendChild(columna);
  });
  window.requestAnimationFrame(track.actualizarFlechas);
}

function renderizarGeneros(generos) {
  paginaGenerosActual = Math.min(paginaGenerosActual, Math.max(1, Math.ceil(generos.length / 6)));
  const contenedor = document.getElementById("grafico-generos");
  const lista = elementoDashboard("div", "dashboard-lista-items");
  const inicio = (paginaGenerosActual - 1) * 6;
  const visibles = generos.slice(inicio, inicio + 6);
  if (!generos.length) {
    contenedor.replaceChildren(elementoDashboard("p", "dashboard-vacio", "Todavía no hay géneros para mostrar."));
    return;
  }
  visibles.forEach((item, indice) => {
    const fila = elementoDashboard("div", "dashboard-lista-fila");
    fila.append(
      elementoDashboard("span", "dashboard-lista-posicion", String(inicio + indice + 1).padStart(2, "0")),
      elementoDashboard("span", "dashboard-lista-nombre", item.genero),
      elementoDashboard("strong", "dashboard-lista-total", String(item.total)),
    );
    lista.appendChild(fila);
  });
  contenedor.replaceChildren(lista);
  const paginacion = elementoDashboard("div", "dashboard-paginacion");
  renderizarPaginacion(paginacion, paginaGenerosActual, Math.ceil(generos.length / 6), (pagina) => {
    paginaGenerosActual = pagina;
    renderizarGeneros(generos);
  });
  contenedor.appendChild(paginacion);
}

function renderizarEstados(indicadores) {
  const contenedor = document.getElementById("grafico-estados");
  contenedor.replaceChildren();
  const estados = [
    ["En préstamo", indicadores.prestamosActivos],
    ["Vencidos", indicadores.prestamosVencidos],
    ["Aprobados · Pendientes de retiro", indicadores.prestamosAprobados],
    ["Pendientes de aprobación", indicadores.prestamosPendientes],
    ["Devueltos", indicadores.prestamosDevueltos],
    ["Rechazados", indicadores.prestamosRechazados],
    ["Cancelados", indicadores.prestamosCancelados],
    ["Total de préstamos registrados", indicadores.totalPrestamos],
  ];
  estados.forEach(([nombre, total]) => {
    const fila = elementoDashboard("div", "dashboard-estado");
    fila.append(elementoDashboard("span", "", nombre), elementoDashboard("strong", "", String(total ?? 0)));
    contenedor.appendChild(fila);
  });
}

function renderizarPopulares(libros) {
  paginaPopularesActual = Math.min(paginaPopularesActual, Math.max(1, Math.ceil(libros.length / 6)));
  const contenedor = document.getElementById("tabla-populares");
  const lista = elementoDashboard("div", "dashboard-lista-items");
  const inicio = (paginaPopularesActual - 1) * 6;
  const visibles = libros.slice(inicio, inicio + 6);
  if (!libros.length) {
    contenedor.replaceChildren(elementoDashboard("p", "dashboard-vacio", "Todavía no hay préstamos registrados."));
    return;
  }
  visibles.forEach((libro, indice) => {
    const fila = elementoDashboard("div", "dashboard-lista-fila dashboard-libro-fila");
    const principal = elementoDashboard("div", "dashboard-libro-principal");
    principal.append(
      elementoDashboard("span", "dashboard-lista-posicion", String(inicio + indice + 1).padStart(2, "0")),
      elementoDashboard("div", "dashboard-libro-titulo", libro.titulo),
    );
    const secundario = elementoDashboard("div", "dashboard-libro-secundario");
    secundario.append(
      elementoDashboard("span", "", libro.autor),
      elementoDashboard("strong", "", libro.prestamos + " préstamos"),
    );
    fila.append(principal, secundario);
    lista.appendChild(fila);
  });
  contenedor.replaceChildren(lista);
  const paginacion = elementoDashboard("div", "dashboard-paginacion");
  renderizarPaginacion(paginacion, paginaPopularesActual, Math.ceil(libros.length / 6), (pagina) => {
    paginaPopularesActual = pagina;
    renderizarPopulares(libros);
  });
  contenedor.appendChild(paginacion);
}

function renderizarResenas(resenas) {
  const contenedor = document.getElementById("lista-resenas");
  const paginacion = document.getElementById("paginacion-resenas");
  contenedor.replaceChildren();
  paginacion.replaceChildren();
  if (!resenas.items.length) {
    contenedor.appendChild(elementoDashboard("p", "dashboard-vacio", "Todavía no hay reseñas publicadas."));
    return;
  }
  resenas.items.forEach((resena) => {
    const tarjeta = elementoDashboard("article", "dashboard-resena-item");
    const encabezado = elementoDashboard("div", "dashboard-resena-encabezado");
    const lectorLibro = elementoDashboard("div", "dashboard-resena-lector");
    lectorLibro.append(
      elementoDashboard("strong", "", resena.lector),
      elementoDashboard("span", "", resena.libro),
    );
    encabezado.append(lectorLibro, elementoDashboard("strong", "dashboard-resena-estrellas", resena.calificacion + "/5"));
    tarjeta.append(
      encabezado,
      elementoDashboard("p", "dashboard-resena-comentario", resena.comentario),
      elementoDashboard("small", "", formatearFechaDashboard(resena.fecha)),
    );
    contenedor.appendChild(tarjeta);
  });
  renderizarPaginacion(paginacion, resenas.pagina, resenas.totalPaginas, (pagina) => cargarEstadisticas(pagina));
}

function renderizarActividad(actividad) {
  const contenedor = document.getElementById("lista-actividad");
  const paginacion = document.getElementById("paginacion-actividad");
  contenedor.replaceChildren();
  paginacion.replaceChildren();
  if (!actividad.length) {
    contenedor.appendChild(elementoDashboard("p", "dashboard-vacio", "Todavía no hay actividad registrada."));
    return;
  }
  const totalPaginas = Math.ceil(actividad.length / 5);
  if (paginaActividadActual > totalPaginas) paginaActividadActual = Math.max(1, totalPaginas);
  const visibles = actividad.slice((paginaActividadActual - 1) * 5, paginaActividadActual * 5);
  visibles.forEach((item) => {
    const fila = elementoDashboard("article", "dashboard-actividad-item");
    const punto = elementoDashboard("span", "dashboard-actividad-punto");
    punto.setAttribute("aria-hidden", "true");
    const informacion = elementoDashboard("div", "dashboard-actividad-info");
    informacion.append(
      elementoDashboard("p", "", item.descripcion),
      elementoDashboard("small", "", formatearFechaDashboard(item.fecha)),
    );
    fila.append(punto, informacion, elementoDashboard("span", "dashboard-actividad-detalle", item.detalle));
    contenedor.appendChild(fila);
  });
  renderizarPaginacion(paginacion, paginaActividadActual, totalPaginas, (pagina) => {
    paginaActividadActual = pagina;
    renderizarActividad(actividad);
  });
}

async function cargarEstadisticas(paginaResenas = paginaResenasActual) {
  const solicitud = ++solicitudDashboardActual;
  botonActualizarDashboard.disabled = true;
  botonActualizarDashboard.textContent = "Actualizando...";
  mostrarMensajeDashboard("Consultando los datos de la biblioteca...");
  try {
    const token = sessionStorage.getItem("papiroToken");
    if (!token) {
      window.location.replace("login.html");
      return;
    }
    const respuesta = await fetch("/api/estadisticas?paginaResenas=" + paginaResenas, {
      headers: { Authorization: "Bearer " + token },
    });
    if (solicitud !== solicitudDashboardActual) return;
    if (respuesta.status === 401) {
      window.location.replace("login.html");
      return;
    }
    if (respuesta.status === 403) {
      mostrarMensajeDashboard("Esta sección es exclusiva para administradores.", true);
      window.setTimeout(() => window.location.replace("index.html"), 1800);
      return;
    }
    const datos = await respuesta.json().catch(() => ({}));
    if (solicitud !== solicitudDashboardActual) return;
    if (!respuesta.ok) throw new Error(datos.error || "No se pudieron cargar las estadísticas.");
    if (!datos.indicadores || !Array.isArray(datos.prestamosMensuales) || !Array.isArray(datos.generos) || !Array.isArray(datos.librosPopulares) || !Array.isArray(datos.actividad) || !datos.resenas || !Array.isArray(datos.resenas.items)) {
      throw new Error("El servidor devolvió estadísticas incompletas. Actualizá la página o intentá nuevamente.");
    }
    paginaResenasActual = datos.resenas?.pagina || 1;
    renderizarIndicadores(datos.indicadores);
    renderizarPrestamosMensuales(datos.prestamosMensuales);
    renderizarGeneros(datos.generos);
    renderizarEstados(datos.indicadores);
    renderizarPopulares(datos.librosPopulares);
    renderizarResenas(datos.resenas);
    renderizarActividad(datos.actividad);
    mostrarMensajeDashboard("Datos actualizados correctamente.");
  } catch (error) {
    if (solicitud !== solicitudDashboardActual) return;
    console.error("Error al cargar el dashboard:", error);
    mostrarMensajeDashboard(error.message || "No se pudieron cargar las estadísticas.", true);
  } finally {
    if (solicitud === solicitudDashboardActual) {
      botonActualizarDashboard.disabled = false;
      botonActualizarDashboard.textContent = "Actualizar datos";
    }
  }
}

botonActualizarDashboard.addEventListener("click", () => cargarEstadisticas(paginaResenasActual));
cargarEstadisticas();
