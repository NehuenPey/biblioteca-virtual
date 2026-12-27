const mensajeDashboard = document.getElementById("dashboard-mensaje");
const botonActualizarDashboard = document.getElementById("actualizar-estadisticas");
let paginaResenasActual = 1;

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
  window.addEventListener("resize", track.actualizarFlechas);
  return track;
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
  const contenedor = document.getElementById("grafico-generos");
  if (!generos.length) {
    contenedor.replaceChildren(elementoDashboard("p", "dashboard-vacio", "Todavía no hay géneros para mostrar."));
    return;
  }
  const track = crearCarruselDashboard(contenedor, "dashboard-track-generos");
  const maximo = Math.max(1, ...generos.map((item) => item.total));
  generos.forEach((item) => {
    const tarjeta = elementoDashboard("article", "dashboard-genero-card");
    tarjeta.append(elementoDashboard("span", "dashboard-genero-nombre", item.genero), elementoDashboard("strong", "", String(item.total)));
    const fondo = elementoDashboard("div", "dashboard-genero-fondo");
    const barra = elementoDashboard("div", "dashboard-genero-valor");
    barra.style.width = (item.total / maximo) * 100 + "%";
    fondo.appendChild(barra);
    tarjeta.appendChild(fondo);
    track.appendChild(tarjeta);
  });
  window.requestAnimationFrame(track.actualizarFlechas);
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
  const contenedor = document.getElementById("tabla-populares");
  if (!libros.length) {
    contenedor.replaceChildren(elementoDashboard("p", "dashboard-vacio", "Todavía no hay préstamos registrados."));
    return;
  }
  const track = crearCarruselDashboard(contenedor, "dashboard-track-populares");
  libros.forEach((libro, indice) => {
    const tarjeta = elementoDashboard("article", "dashboard-libro-card");
    tarjeta.append(
      elementoDashboard("span", "dashboard-libro-posicion", "#" + (indice + 1)),
      elementoDashboard("h3", "", libro.titulo),
      elementoDashboard("p", "", libro.autor),
      elementoDashboard("strong", "dashboard-libro-prestamos", libro.prestamos + " préstamos"),
    );
    const datos = elementoDashboard("div", "dashboard-libro-datos");
    datos.append(
      elementoDashboard("span", "", libro.favoritos + " favoritos"),
      elementoDashboard("span", "", libro.cantidadResenas ? libro.promedio.toFixed(1) + " / 5 (" + libro.cantidadResenas + ")" : "Sin reseñas"),
    );
    tarjeta.appendChild(datos);
    track.appendChild(tarjeta);
  });
  window.requestAnimationFrame(track.actualizarFlechas);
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

  if (resenas.totalPaginas > 1) {
    const anterior = elementoDashboard("button", "dashboard-pagina", "Anterior");
    anterior.type = "button";
    anterior.disabled = resenas.pagina <= 1;
    anterior.addEventListener("click", () => cargarEstadisticas(resenas.pagina - 1));
    const indicador = elementoDashboard("span", "dashboard-pagina-indicador", "Página " + resenas.pagina + " de " + resenas.totalPaginas);
    const siguiente = elementoDashboard("button", "dashboard-pagina", "Siguiente");
    siguiente.type = "button";
    siguiente.disabled = resenas.pagina >= resenas.totalPaginas;
    siguiente.addEventListener("click", () => cargarEstadisticas(resenas.pagina + 1));
    paginacion.append(anterior, indicador, siguiente);
  }
}

function renderizarActividad(actividad) {
  const contenedor = document.getElementById("lista-actividad");
  contenedor.replaceChildren();
  if (!actividad.length) {
    contenedor.appendChild(elementoDashboard("p", "dashboard-vacio", "Todavía no hay actividad registrada."));
    return;
  }
  actividad.forEach((item) => {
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
}

async function cargarEstadisticas(paginaResenas = paginaResenasActual) {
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
    if (respuesta.status === 401) {
      window.location.replace("login.html");
      return;
    }
    if (respuesta.status === 403) {
      mostrarMensajeDashboard("Esta sección es exclusiva para administradores.", true);
      window.setTimeout(() => window.location.replace("index.html"), 1800);
      return;
    }
    const datos = await respuesta.json();
    if (!respuesta.ok) throw new Error(datos.error || "No se pudieron cargar las estadísticas.");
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
    console.error("Error al cargar el dashboard:", error);
    mostrarMensajeDashboard(error.message || "No se pudieron cargar las estadísticas.", true);
  } finally {
    botonActualizarDashboard.disabled = false;
    botonActualizarDashboard.textContent = "Actualizar datos";
  }
}

botonActualizarDashboard.addEventListener("click", () => cargarEstadisticas(paginaResenasActual));
cargarEstadisticas();
