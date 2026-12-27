const mensajeDashboard = document.getElementById("dashboard-mensaje");
const botonActualizarDashboard = document.getElementById("actualizar-estadisticas");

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

function renderizarIndicadores(datos) {
  const valores = {
    "stat-libros": datos.totalLibros,
    "stat-disponibles": datos.ejemplaresDisponibles,
    "stat-ejemplares-total": `${datos.totalEjemplares} ejemplares en total`,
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
  contenedor.replaceChildren();
  const maximo = Math.max(1, ...meses.map((mes) => mes.total));
  meses.forEach((mes) => {
    const columna = elementoDashboard("div", "dashboard-barra-mes");
    columna.appendChild(elementoDashboard("strong", "", String(mes.total)));
    const fondo = elementoDashboard("div", "dashboard-barra-fondo");
    const barra = elementoDashboard("div", "dashboard-barra-valor");
    barra.style.height = `${mes.total === 0 ? 0 : Math.max(5, (mes.total / maximo) * 100)}%`;
    barra.setAttribute("aria-label", `${mes.total} préstamos`);
    fondo.appendChild(barra);
    columna.append(fondo, elementoDashboard("small", "", mes.mes));
    contenedor.appendChild(columna);
  });
}

function renderizarGeneros(generos) {
  const contenedor = document.getElementById("grafico-generos");
  contenedor.replaceChildren();
  if (!generos.length) {
    contenedor.appendChild(elementoDashboard("p", "dashboard-vacio", "Todavía no hay géneros para mostrar."));
    return;
  }
  const maximo = Math.max(1, ...generos.map((item) => item.total));
  generos.forEach((item) => {
    const fila = elementoDashboard("div", "dashboard-genero");
    fila.appendChild(elementoDashboard("span", "", item.genero));
    const fondo = elementoDashboard("div", "dashboard-genero-fondo");
    const barra = elementoDashboard("div", "dashboard-genero-valor");
    barra.style.width = `${(item.total / maximo) * 100}%`;
    fondo.appendChild(barra);
    fila.append(fondo, elementoDashboard("strong", "", String(item.total)));
    contenedor.appendChild(fila);
  });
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
  contenedor.replaceChildren();
  if (!libros.length) {
    contenedor.appendChild(elementoDashboard("p", "dashboard-vacio", "Todavía no hay préstamos registrados."));
    return;
  }
  const tabla = elementoDashboard("table", "dashboard-tabla");
  const encabezado = elementoDashboard("thead");
  const filaTitulo = elementoDashboard("tr");
  ["Libro", "Préstamos", "Favoritos", "Valoración"].forEach((titulo) => filaTitulo.appendChild(elementoDashboard("th", "", titulo)));
  encabezado.appendChild(filaTitulo);
  const cuerpo = elementoDashboard("tbody");
  libros.forEach((libro) => {
    const fila = elementoDashboard("tr");
    const titulo = elementoDashboard("td");
    titulo.append(elementoDashboard("span", "", libro.titulo), elementoDashboard("small", "", libro.autor));
    fila.append(
      titulo,
      elementoDashboard("td", "", String(libro.prestamos)),
      elementoDashboard("td", "", String(libro.favoritos)),
      elementoDashboard("td", "", libro.cantidadResenas ? `${libro.promedio.toFixed(1)} / 5` : "Sin reseñas"),
    );
    cuerpo.appendChild(fila);
  });
  tabla.append(encabezado, cuerpo);
  contenedor.appendChild(tabla);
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
    const tipo = elementoDashboard("span", "dashboard-actividad-punto");
    tipo.setAttribute("aria-hidden", "true");
    const informacion = elementoDashboard("div", "dashboard-actividad-info");
    informacion.append(
      elementoDashboard("p", "", item.descripcion),
      elementoDashboard("small", "", formatearFechaDashboard(item.fecha)),
    );
    fila.append(tipo, informacion, elementoDashboard("span", "dashboard-actividad-detalle", item.detalle));
    contenedor.appendChild(fila);
  });
}

async function cargarEstadisticas() {
  botonActualizarDashboard.disabled = true;
  botonActualizarDashboard.textContent = "Actualizando...";
  mostrarMensajeDashboard("Consultando los datos de la biblioteca...");

  try {
    const token = sessionStorage.getItem("papiroToken");
    if (!token) {
      window.location.replace("login.html");
      return;
    }
    const respuesta = await fetch("/api/estadisticas", {
      headers: { Authorization: `Bearer ${token}` },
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
    renderizarIndicadores(datos.indicadores);
    renderizarPrestamosMensuales(datos.prestamosMensuales);
    renderizarGeneros(datos.generos);
    renderizarEstados(datos.indicadores);
    renderizarPopulares(datos.librosPopulares);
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

botonActualizarDashboard.addEventListener("click", cargarEstadisticas);
cargarEstadisticas();
