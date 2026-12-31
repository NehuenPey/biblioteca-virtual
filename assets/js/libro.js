const contenedorDetalle = document.getElementById("detalle-libro");

let ejemplarDisponibleId = null;
let solicitudEnProceso = false;
let libroEsFavorito = false;
let prestamoCancelableId = null;
let inventarioLibro = { stockTotal: 0, stockDisponible: 0, stockPrestado: 0 };

function obtenerIdLibro() {
  const parametros = new URLSearchParams(window.location.search);
  return parametros.get("id");
}

function buscarLibro(id) {
  return libros.find((libro) => libro.id === id);
}

function crearElemento(etiqueta, clase, texto) {
  const elemento = document.createElement(etiqueta);

  if (clase) {
    elemento.classList.add(...clase.split(/\s+/).filter(Boolean));
  }
  if (texto !== undefined && texto !== null) {
    elemento.textContent = texto;
  }

  return elemento;
}

function mostrarLibroNoEncontrado() {
  const contenedor = crearElemento("div", "libro-no-encontrado");

  const titulo = crearElemento("h1", null, "Libro no encontrado");

  const mensaje = crearElemento(
    "p",
    null,
    "El libro que estás buscando no existe o fue eliminado.",
  );

  const enlace = crearElemento("a", null, "Volver al catálogo");

  enlace.href = "catalogo.html";

  contenedor.append(titulo, mensaje, enlace);

  contenedorDetalle.replaceChildren(contenedor);
}

async function obtenerEjemplarDisponible(libroId) {
  const respuesta = await fetch(
    `/api/libros/${encodeURIComponent(libroId)}/ejemplares`,
  );

  if (!respuesta.ok) {
    throw new Error("No se pudo consultar la disponibilidad del libro.");
  }

  const datos = await respuesta.json();

  if (!Array.isArray(datos.ejemplares)) {
    throw new Error("La respuesta de ejemplares no es válida.");
  }

  inventarioLibro = {
    stockTotal: Number(datos.stockTotal ?? datos.total ?? 0),
    stockDisponible: Number(datos.stockDisponible ?? datos.ejemplares.filter((item) => item.disponible).length),
    stockPrestado: Number(datos.stockPrestado ?? 0),
    stockMantenimiento: Number(datos.stockMantenimiento ?? 0),
  };
  return (
    datos.ejemplares.find((ejemplar) => ejemplar.disponible === true) ?? null
  );
}

async function cargarPrestamoCancelable(libroId) {
  prestamoCancelableId = null;
  const token = obtenerToken();
  if (!token) return;

  const respuesta = await fetch("/api/prestamos/mis-prestamos", {
    headers: { Authorization: `Bearer ${token}` },
  });
  const datos = await respuesta.json();
  if (respuesta.status === 401 || respuesta.status === 403) {
    cerrarSesion();
    return;
  }
  if (!respuesta.ok || !Array.isArray(datos.prestamos)) {
    throw new Error(datos.error || "No se pudo consultar tu solicitud de préstamo.");
  }

  const solicitud = datos.prestamos.find((prestamo) =>
    prestamo.estado === "APPROVED" &&
    prestamo.bookCopy?.book?.id === libroId
  );
  prestamoCancelableId = solicitud?.id || null;
}

async function cargarEstadoFavorito(libroId) {
  libroEsFavorito = false;
  const token = obtenerToken();
  if (!token) return;

  try {
    const respuesta = await fetch("/api/favoritos", {
      headers: { Authorization: `Bearer ${token}` },
    });
    if (!respuesta.ok) {
      throw new Error(
        `No se pudieron consultar los favoritos: ${respuesta.status}`,
      );
    }
    const datos = await respuesta.json();
    if (!Array.isArray(datos.favoritos)) {
      throw new Error("La respuesta de favoritos no es válida.");
    }
    libroEsFavorito = datos.favoritos.some(
      (favorito) => favorito.bookId === libroId,
    );
  } catch (error) {
    console.error("No se pudo consultar el estado del favorito:", error);
  }
}

async function alternarFavoritoDetalle(libroId, boton) {
  const token = obtenerToken();
  if (!token) {
    mostrarNotificacionGlobal(
      "Iniciá sesión para guardar libros en favoritos.",
      "error",
    );
    return;
  }

  boton.disabled = true;
  try {
    const respuesta = await fetch(
      `/api/favoritos/${encodeURIComponent(libroId)}`,
      {
        method: libroEsFavorito ? "DELETE" : "POST",
        headers: { Authorization: `Bearer ${token}` },
      },
    );
    const datos = await respuesta.json();
    if (!respuesta.ok) {
      throw new Error(datos.error || "No se pudo actualizar el favorito.");
    }

    libroEsFavorito = !libroEsFavorito;
    boton.textContent = libroEsFavorito
      ? "Quitar de favoritos"
      : "Agregar a favoritos";
    boton.setAttribute("aria-pressed", String(libroEsFavorito));
    mostrarNotificacionGlobal(
      libroEsFavorito
        ? "Libro agregado a favoritos."
        : "Libro eliminado de favoritos.",
    );
  } catch (error) {
    console.error("Error al actualizar favorito:", error);
    mostrarNotificacionGlobal(error.message, "error");
  } finally {
    boton.disabled = false;
  }
}

function mostrarMensajePrestamo(mensaje, tipo = "") {
  const elemento = document.getElementById("mensaje-prestamo");

  if (!elemento) return;

  elemento.textContent = mensaje;
  elemento.className = "mensaje-prestamo";

  if (tipo) {
    elemento.classList.add(`mensaje-prestamo-${tipo}`);
  }
}

function renderizarDetalleLibro(libro, usuario) {
  const disponible = inventarioLibro.stockDisponible > 0 && Boolean(ejemplarDisponibleId);

  const detalle = crearElemento("div", "detalle-contenido");

  // Portada
  const contenedorPortada = crearElemento("div", "detalle-portada");

  const imagen = document.createElement("img");

  if (typeof libro.portada === "string" &&
      (libro.portada.startsWith("/assets/img/") ||
       libro.portada.startsWith("https://") ||
       libro.portada.startsWith("data:image/"))) {
    imagen.src = libro.portada;
  }

  imagen.alt = `Portada de ${libro.titulo || "libro"}`;
  imagen.loading = "eager";
  imagen.decoding = "async";
  imagen.addEventListener("error", () => {
    imagen.remove();
    contenedorPortada.appendChild(crearElemento("span", "portada-sin-imagen", "Portada no disponible"));
  }, { once: true });
  if (imagen.src) contenedorPortada.appendChild(imagen);
  else contenedorPortada.appendChild(crearElemento("span", "portada-sin-imagen", "Portada no disponible"));

  // Información del libro
  const informacion = crearElemento("article", "detalle-informacion");

  const genero = crearElemento("span", "detalle-genero", libro.genero || "Sin género");

  const titulo = crearElemento("h1", null, libro.titulo);

  const autor = crearElemento("p", "detalle-autor", libro.autor);

  // Datos bibliográficos
  const datos = crearElemento("section", "detalle-datos");
  datos.setAttribute("aria-label", "Ficha técnica del libro");
  datos.appendChild(crearElemento("h2", "detalle-datos-titulo", "Ficha técnica"));

  const anio = crearElemento("p", "detalle-dato");
  anio.append(
    crearElemento("strong", null, "Año de publicación: "),
    document.createTextNode(libro.anio ?? "No disponible"),
  );

  const editorial = crearElemento("p", "detalle-dato");
  editorial.append(
    crearElemento("strong", null, "Editorial: "),
    document.createTextNode(libro.editorial ?? "No disponible"),
  );

  const isbn = crearElemento("p", "detalle-dato");
  isbn.append(
    crearElemento("strong", null, "ISBN: "),
    document.createTextNode(libro.isbn ?? "No disponible"),
  );

  const estado = crearElemento("p", "detalle-dato");
  const etiquetaEstado = crearElemento("strong", null, "Estado: ");

  const valorEstado = crearElemento(
    "span",
    disponible ? "disponible" : "prestado",
    disponible ? "Disponible" : "No disponible",
  );

  estado.append(etiquetaEstado, valorEstado);

  const stock = crearElemento("p", "detalle-dato");
  stock.append(
    crearElemento("strong", null, "Ejemplares disponibles: "),
    document.createTextNode(String(inventarioLibro.stockDisponible)),
  );
  const totalStock = crearElemento("p", "detalle-dato");
  totalStock.append(
    crearElemento("strong", null, "Stock total: "),
    document.createTextNode(String(inventarioLibro.stockTotal)),
  );
  datos.append(anio, editorial, isbn, estado, stock, totalStock);

  // Sinopsis
  const sinopsis = crearElemento("section", "detalle-sinopsis");

  const tituloSinopsis = crearElemento("h2", null, "Sinopsis");

  const textoSinopsis = crearElemento("p", null, libro.sinopsis?.trim() || "No hay una sinopsis disponible para este libro.");

  sinopsis.append(tituloSinopsis, textoSinopsis);

  informacion.append(genero, titulo, autor, datos, sinopsis);

  if (usuario?.role === "ADMIN") {
    const botonEditar = crearElemento(
      "button",
      "boton-principal",
      "Editar información del libro",
    );
    botonEditar.type = "button";
    botonEditar.addEventListener("click", () => abrirEditorLibro(libro));
    informacion.appendChild(botonEditar);
  } else {
    if (usuario?.role === "READER") {
      const botonFavorito = crearElemento(
        "button",
        "boton-favorito-detalle",
        libroEsFavorito ? "Quitar de favoritos" : "Agregar a favoritos",
      );
      botonFavorito.type = "button";
      botonFavorito.setAttribute("aria-pressed", String(libroEsFavorito));
      botonFavorito.addEventListener("click", () =>
        alternarFavoritoDetalle(libro.id, botonFavorito),
      );
      informacion.appendChild(botonFavorito);
    }

    const textoAccion = prestamoCancelableId
      ? "Cancelar solicitud"
      : disponible ? "Solicitar préstamo" : "No disponible";
    const boton = crearElemento("button", "boton-reservar", textoAccion);
    boton.id = "boton-reservar";
    boton.disabled = !prestamoCancelableId && !disponible;
    if (prestamoCancelableId) boton.classList.add("boton-cancelar-prestamo");

    const mensaje = crearElemento("p", "mensaje-prestamo");
    mensaje.id = "mensaje-prestamo";
    mensaje.setAttribute("role", "status");
    mensaje.setAttribute("aria-live", "polite");
    informacion.append(boton, mensaje);
  }

  detalle.append(contenedorPortada, informacion);
  contenedorDetalle.replaceChildren(detalle);
  renderizarLibrosRelacionados(libro);
  renderizarSeccionResenas(libro, usuario);
  configurarBotonReserva();
}

function crearTarjetaRelacionada(libro) {
  const tarjeta = crearElemento("article", "tarjeta-relacionada");
  const enlace = crearElemento("a", "enlace-relacionado");
  enlace.href = `libro.html?id=${encodeURIComponent(libro.id)}`;

  const portada = crearElemento("div", "portada-relacionada");
  const imagen = document.createElement("img");
  if (typeof libro.portada === "string" &&
      (libro.portada.startsWith("/assets/img/") ||
       libro.portada.startsWith("https://") ||
       libro.portada.startsWith("data:image/"))) {
    imagen.src = libro.portada;
  }
  imagen.alt = `Portada de ${libro.titulo || "libro"}`;
  imagen.loading = "lazy";
  imagen.decoding = "async";
  imagen.addEventListener("error", () => {
    imagen.remove();
    portada.appendChild(crearElemento("span", "portada-sin-imagen", "Portada no disponible"));
  }, { once: true });
  if (imagen.src) portada.appendChild(imagen);
  else portada.appendChild(crearElemento("span", "portada-sin-imagen", "Portada no disponible"));

  const informacion = crearElemento("div", "informacion-relacionada");
  informacion.append(
    crearElemento("h3", null, libro.titulo || "Sin título"),
    crearElemento(
      "p",
      "autor-relacionado",
      libro.autor || "Autor no disponible",
    ),
    crearElemento("span", "genero-relacionado", libro.genero || "Sin género"),
  );

  enlace.append(portada, informacion);
  tarjeta.appendChild(enlace);
  return tarjeta;
}

function renderizarLibrosRelacionados(libroActual) {
  const existentes = libros.filter((libro) => libro.id !== libroActual.id);
  const autorActual = (libroActual.autor || "").trim().toLocaleLowerCase("es");
  const generoActual = (libroActual.genero || "")
    .trim()
    .toLocaleLowerCase("es");

  const mismoAutor = existentes.filter(
    (libro) =>
      autorActual &&
      (libro.autor || "").trim().toLocaleLowerCase("es") === autorActual,
  );
  const mismosGeneros = existentes.filter(
    (libro) =>
      generoActual &&
      (libro.genero || "").trim().toLocaleLowerCase("es") === generoActual,
  );

  const seleccionados = [];
  const ids = new Set();
  const agregar = (lista) => {
    for (const relacionado of lista) {
      if (seleccionados.length >= 8) break;
      if (!ids.has(relacionado.id)) {
        ids.add(relacionado.id);
        seleccionados.push(relacionado);
      }
    }
  };

  agregar(mismoAutor);
  agregar(mismosGeneros);

  if (seleccionados.length < 4) {
    agregar(existentes.filter((libro) => libro.destacado));
  }
  if (seleccionados.length < 4) agregar(existentes);

  if (!seleccionados.length) return;

  const seccion = crearElemento("section", "seccion-relacionados");
  seccion.setAttribute("aria-label", "Libros relacionados");

  const encabezado = crearElemento("div", "encabezado-relacionados");
  const textos = crearElemento("div");
  textos.append(
    crearElemento("h2", null, "Podría interesarte también..."),
    crearElemento("p", null, "Descubrí otras lecturas de nuestro catálogo."),
  );

  const controles = crearElemento("div", "controles-relacionados");
  const anterior = crearElemento("button", "control-relacionados", "‹");
  anterior.type = "button";
  anterior.setAttribute("aria-label", "Ver libros anteriores");
  const siguiente = crearElemento("button", "control-relacionados", "›");
  siguiente.type = "button";
  siguiente.setAttribute("aria-label", "Ver más libros");
  controles.append(anterior, siguiente);
  encabezado.append(textos, controles);

  const carrusel = crearElemento("div", "carrusel-relacionados");
  carrusel.setAttribute("tabindex", "0");
  carrusel.setAttribute("aria-label", "Carrusel de libros relacionados");
  seleccionados.forEach((relacionado) => {
    carrusel.appendChild(crearTarjetaRelacionada(relacionado));
  });

  anterior.addEventListener("click", () => {
    carrusel.scrollBy({
      left: -carrusel.clientWidth * 0.8,
      behavior: "smooth",
    });
  });
  siguiente.addEventListener("click", () => {
    carrusel.scrollBy({ left: carrusel.clientWidth * 0.8, behavior: "smooth" });
  });

  seccion.append(encabezado, carrusel);
  contenedorDetalle.appendChild(seccion);
}

function crearCampoEditor(
  etiqueta,
  nombre,
  valor,
  tipo = "text",
  multilinea = false,
) {
  const grupo = crearElemento("label", "editor-libro-campo");
  grupo.appendChild(crearElemento("span", null, etiqueta));
  const campo = document.createElement(multilinea ? "textarea" : "input");
  campo.name = nombre;
  campo.value = valor ?? "";
  if (!multilinea) campo.type = tipo;
  if (nombre === "anio") {
    campo.min = "0";
    campo.step = "1";
  }
  grupo.appendChild(campo);
  return grupo;
}

function mostrarMensajeEditor(contenedor, mensaje, tipo = "") {
  contenedor.textContent = mensaje;
  contenedor.className = "editor-libro-mensaje";
  if (tipo) contenedor.classList.add(`editor-libro-mensaje-${tipo}`);
}

function abrirEditorLibro(libro) {
  document.getElementById("modal-editar-libro")?.remove();

  const modal = document.createElement("dialog");
  modal.id = "modal-editar-libro";
  modal.className = "modal-editor-libro";
  const formulario = document.createElement("form");
  formulario.className = "editor-libro-formulario";

  const encabezado = crearElemento("header", "editor-libro-encabezado");
  encabezado.append(crearElemento("h2", null, "Editar información del libro"));
  const cerrar = crearElemento("button", "modal-historial-cerrar", "Cerrar");
  cerrar.type = "button";
  cerrar.addEventListener("click", () => modal.close());
  encabezado.appendChild(cerrar);

  const campos = crearElemento("div", "editor-libro-campos");
  campos.append(
    crearCampoEditor("Título", "titulo", libro.titulo),
    crearCampoEditor("Autor", "autor", libro.autor),
    crearCampoEditor("Género", "genero", libro.genero),
    crearCampoEditor("Editorial", "editorial", libro.editorial),
    crearCampoEditor("ISBN", "isbn", libro.isbn),
    crearCampoEditor("Año", "anio", libro.anio, "number"),
    crearCampoEditor("Portada (ruta o URL)", "portada", libro.portada),
    crearCampoEditor("Stock total", "stockTotalObjetivo", inventarioLibro.stockTotal, "number"),
    crearCampoEditor("Sinopsis", "sinopsis", libro.sinopsis, "text", true),
  );

  const grupoArchivoPortada = crearElemento("label", "editor-libro-campo");
  grupoArchivoPortada.appendChild(crearElemento("span", null, "O seleccionar una portada desde tu PC (JPG, PNG o WebP; máximo 1 MB)"));
  const archivoPortada = document.createElement("input");
  archivoPortada.type = "file";
  archivoPortada.accept = "image/jpeg,image/png,image/webp";
  grupoArchivoPortada.appendChild(archivoPortada);
  campos.appendChild(grupoArchivoPortada);

  const destacadoLabel = crearElemento("label", "editor-libro-destacado");
  const destacado = document.createElement("input");
  destacado.type = "checkbox";
  destacado.name = "destacado";
  destacado.checked = Boolean(libro.destacado);
  destacadoLabel.append(
    destacado,
    document.createTextNode(" Mostrar como destacado"),
  );

  const mensaje = crearElemento("p", "editor-libro-mensaje");
  mensaje.setAttribute("role", "status");
  mensaje.setAttribute("aria-live", "polite");

  const acciones = crearElemento("div", "editor-libro-acciones");
  const cancelar = crearElemento("button", "boton-secundario", "Cancelar");
  cancelar.type = "button";
  cancelar.addEventListener("click", () => modal.close());
  const guardar = crearElemento("button", "boton-principal", "Guardar cambios");
  guardar.type = "submit";
  acciones.append(cancelar, guardar);

  formulario.append(encabezado, campos, destacadoLabel, mensaje, acciones);
  formulario.addEventListener("submit", async (evento) => {
    evento.preventDefault();
    if (!formulario.reportValidity()) return;

    const token = obtenerToken();
    if (!token) {
      mostrarMensajeEditor(
        mensaje,
        "Tu sesión expiró. Iniciá sesión nuevamente.",
        "error",
      );
      return;
    }

    const datos = Object.fromEntries(new FormData(formulario).entries());
    const archivo = archivoPortada.files?.[0];
    if (archivo) {
      if (!["image/jpeg", "image/png", "image/webp"].includes(archivo.type) || archivo.size > 1024 * 1024) {
        mostrarMensajeEditor(mensaje, "Elegí una imagen JPG, PNG o WebP de hasta 1 MB.", "error");
        return;
      }
      try {
        datos.portada = await new Promise((resolve, reject) => {
          const reader = new FileReader();
          reader.onload = () => resolve(String(reader.result));
          reader.onerror = () => reject(new Error("No se pudo leer la imagen."));
          reader.readAsDataURL(archivo);
        });
      } catch (error) {
        mostrarMensajeEditor(mensaje, error.message, "error");
        return;
      }
    }
    datos.anio = datos.anio === "" ? null : Number(datos.anio);
    const stockTotalObjetivo = Number(datos.stockTotalObjetivo);
    delete datos.stockTotalObjetivo;
    if (!Number.isInteger(stockTotalObjetivo) || stockTotalObjetivo < 0 || stockTotalObjetivo > 5000) {
      mostrarMensajeEditor(mensaje, "El stock debe ser un entero entre 0 y 5000.", "error");
      return;
    }
    datos.destacado = destacado.checked;
    for (const campo of ["editorial", "isbn", "portada", "sinopsis"]) {
      datos[campo] = datos[campo].trim() || null;
    }

    guardar.disabled = true;
    guardar.textContent = "Guardando...";
    mostrarMensajeEditor(mensaje, "Guardando cambios...");

    try {
      const respuesta = await fetch(
        `/api/libros/${encodeURIComponent(libro.id)}`,
        {
          method: "PUT",
          headers: {
            "Content-Type": "application/json",
            Authorization: `Bearer ${token}`,
          },
          body: JSON.stringify(datos),
        },
      );
      const resultado = await respuesta.json();
      if (respuesta.status === 401 || respuesta.status === 403) {
        throw new Error("No tenés permisos para editar este libro.");
      }
      if (!respuesta.ok)
        throw new Error(resultado.error || "No se pudo actualizar el libro.");

      const respuestaStock = await fetch(`/api/libros/${encodeURIComponent(libro.id)}/stock`, {
        method: "PUT",
        headers: { "Content-Type": "application/json", Authorization: `Bearer ${token}` },
        body: JSON.stringify({ cantidad: stockTotalObjetivo }),
      });
      const resultadoStock = await respuestaStock.json();
      if (!respuestaStock.ok) throw new Error(resultadoStock.error || "No se pudo actualizar el stock.");
      Object.assign(libro, resultado);
      mostrarMensajeEditor(
        mensaje,
        "Los cambios se guardaron correctamente.",
        "exito",
      );
      const usuario = obtenerUsuario();
      const ejemplar = await obtenerEjemplarDisponible(libro.id);
      ejemplarDisponibleId = ejemplar ? ejemplar.id : null;
      renderizarDetalleLibro(libro, usuario);
      modal.close();
      if (typeof mostrarNotificacionGlobal === "function") {
        mostrarNotificacionGlobal(
          "Información del libro actualizada correctamente.",
        );
      }
    } catch (error) {
      mostrarMensajeEditor(
        mensaje,
        error.message || "No se pudieron guardar los cambios.",
        "error",
      );
      guardar.disabled = false;
      guardar.textContent = "Guardar cambios";
    }
  });

  modal.appendChild(formulario);
  modal.addEventListener("click", (evento) => {
    if (evento.target === modal) modal.close();
  });
  document.body.appendChild(modal);
  modal.showModal();
}

function configurarBotonReserva() {
  const boton = document.getElementById("boton-reservar");

  if (!boton || obtenerUsuario()?.role === "ADMIN") return;

  if (prestamoCancelableId) {
    boton.addEventListener("click", cancelarSolicitudDesdeDetalle);
  } else if (ejemplarDisponibleId) {
    boton.addEventListener("click", solicitarPrestamo);
  }
}

async function cancelarSolicitudDesdeDetalle() {
  const boton = document.getElementById("boton-reservar");
  if (!boton || !prestamoCancelableId || solicitudEnProceso) return;

  if (!window.confirm("¿Querés cancelar esta solicitud? Podrás volver a solicitar el libro si sigue disponible.")) return;

  const token = obtenerToken();
  if (!token) {
    window.location.href = "login.html";
    return;
  }

  solicitudEnProceso = true;
  boton.disabled = true;
  boton.textContent = "Cancelando...";
  try {
    const respuesta = await fetch(
      `/api/prestamos/${encodeURIComponent(prestamoCancelableId)}/cancelar`,
      {
        method: "PATCH",
        headers: { Authorization: `Bearer ${token}` },
      },
    );
    const datos = await respuesta.json();
    if (respuesta.status === 401 || respuesta.status === 403) {
      cerrarSesion();
      throw new Error("Tu sesión expiró. Iniciá sesión nuevamente.");
    }
    if (!respuesta.ok) throw new Error(datos.error || "No se pudo cancelar la solicitud.");

    prestamoCancelableId = null;
    const ejemplar = await obtenerEjemplarDisponible(obtenerIdLibro());
    ejemplarDisponibleId = ejemplar ? ejemplar.id : null;
    await actualizarContadorPrestamos(obtenerUsuario());
    renderizarDetalleLibro(buscarLibro(obtenerIdLibro()), obtenerUsuario());
    mostrarMensajePrestamo(datos.mensaje || "Solicitud cancelada correctamente.", "exito");
  } catch (error) {
    mostrarMensajePrestamo(error.message, "error");
    boton.disabled = false;
    boton.textContent = "Cancelar solicitud";
  } finally {
    solicitudEnProceso = false;
  }
}

async function solicitarPrestamo() {
  const boton = document.getElementById("boton-reservar");

  if (!boton || solicitudEnProceso || !ejemplarDisponibleId) {
    return;
  }

  const token = obtenerToken();

  if (!token) {
    const continuar = window.confirm(
      "Necesitás iniciar sesión para solicitar un préstamo. ¿Querés ingresar ahora?",
    );

    if (continuar) {
      window.location.href = "login.html";
    }

    return;
  }

  const confirmar = window.confirm(
    "¿Querés solicitar este ejemplar? La solicitud quedará registrada en tu historial.",
  );

  if (!confirmar) return;

  solicitudEnProceso = true;
  boton.disabled = true;
  boton.textContent = "Procesando solicitud...";

  try {
    const respuesta = await fetch("/api/prestamos", {
      method: "POST",
      headers: {
        "Content-Type": "application/json",
        Authorization: `Bearer ${token}`,
      },
      body: JSON.stringify({
        bookCopyId: ejemplarDisponibleId,
      }),
    });

    const datos = await respuesta.json();

    if (!respuesta.ok) {
      if (respuesta.status === 401) {
        cerrarSesion();
        mostrarMensajePrestamo(
          "Tu sesión expiró. Iniciá sesión nuevamente.",
          "error",
        );

        boton.textContent = "Iniciar sesión";
        boton.disabled = false;

        boton.onclick = () => {
          window.location.href = "login.html";
        };

        return;
      }

      if (respuesta.status === 409) {
        ejemplarDisponibleId = null;
        boton.textContent = "No disponible";
        mostrarMensajePrestamo(
          datos.error || "Este ejemplar ya no está disponible.",
          "error",
        );
        return;
      }

      throw new Error(
        datos.error || "No se pudo registrar la solicitud de préstamo.",
      );
    }

    ejemplarDisponibleId = null;
    boton.textContent = "Solicitud enviada";
    await actualizarContadorPrestamos(obtenerUsuario());
    mostrarMensajePrestamo(
      "¡Préstamo aprobado! Ya podés retirar el ejemplar en la biblioteca.",
      "exito",
    );
  } catch (error) {
    console.error("Error al solicitar el préstamo:", error);

    boton.disabled = false;
    boton.textContent = "Reintentar";

    mostrarMensajePrestamo(
      error.message || "Ocurrió un error al solicitar el préstamo.",
      "error",
    );
  } finally {
    solicitudEnProceso = false;
  }
}

async function iniciarDetalleLibro() {
  try {
    await cargarLibros();

    const usuario = await obtenerPerfil();
    const libro = buscarLibro(obtenerIdLibro());

    if (!libro) {
      mostrarLibroNoEncontrado();
      return;
    }

    if (usuario?.role === "READER") {
      await cargarEstadoFavorito(libro.id);
      await cargarPrestamoCancelable(libro.id);
    }

    const ejemplar = await obtenerEjemplarDisponible(libro.id);

    ejemplarDisponibleId = ejemplar ? ejemplar.id : null;

    renderizarDetalleLibro(libro, usuario);
  } catch (error) {
    console.error("No se pudo cargar el detalle del libro:", error);
    mostrarErrorCarga(contenedorDetalle, error.message || "No se pudo cargar el detalle del libro.");
  }
}

iniciarDetalleLibro();

function crearTarjetaResena(resena, usuario, resenaPropia, recargar) {
  const tarjeta = crearElemento("article", "tarjeta-resena");
  const encabezado = crearElemento("div", "resena-encabezado");
  const autor = crearElemento(
    "strong",
    "resena-autor",
    `${resena.user?.nombre || "Lector"} ${resena.user?.apellido || ""}`.trim(),
  );
  const fecha = crearElemento(
    "time",
    "resena-fecha",
    new Date(resena.createdAt).toLocaleDateString("es-AR"),
  );
  fecha.dateTime = resena.createdAt;
  encabezado.append(autor, fecha);

  const puntuacion = crearElemento(
    "p",
    "resena-estrellas",
    `${"★".repeat(resena.calificacion)}${"☆".repeat(5 - resena.calificacion)}`,
  );
  puntuacion.setAttribute(
    "aria-label",
    `${resena.calificacion} de 5 estrellas`,
  );

  const comentario = crearElemento("p", "resena-comentario", resena.comentario);
  tarjeta.append(encabezado, puntuacion, comentario);

  const puedeEditar = usuario?.role === "READER" && resenaPropia;
  const puedeEliminar = puedeEditar || usuario?.role === "ADMIN";

  if (puedeEditar || puedeEliminar) {
    const acciones = crearElemento("div", "resena-acciones");

    if (puedeEditar) {
      const editar = crearElemento(
        "button",
        "resena-boton resena-boton-editar",
        "Editar mi reseña",
      );
      editar.type = "button";
      editar.addEventListener("click", () => {
        const formulario = document.getElementById("formulario-resena");
        if (!formulario) return;
        formulario.hidden = false;
        formulario.elements.calificacion.value = String(resena.calificacion);
        formulario.elements.comentario.value = resena.comentario;
        formulario.dataset.resenaId = resena.id;
        formulario.querySelector('[type="submit"]').textContent =
          "Guardar cambios";
        formulario.querySelector(".resena-cancelar-edicion").hidden = false;
        formulario.querySelector("h3").textContent = "Editar tu opinión";
        formulario.scrollIntoView({ behavior: "smooth", block: "center" });
        formulario.elements.comentario.focus();
      });
      acciones.appendChild(editar);
    }

    if (puedeEliminar) {
      const eliminar = crearElemento(
        "button",
        "resena-boton resena-boton-eliminar",
        usuario?.role === "ADMIN" && !resenaPropia
          ? "Eliminar reseña"
          : "Eliminar mi reseña",
      );
      eliminar.type = "button";
      eliminar.addEventListener("click", async () => {
        const confirmar = window.confirm(
          "¿Querés eliminar esta reseña? Esta acción no se puede deshacer.",
        );
        if (!confirmar) return;
        eliminar.disabled = true;
        try {
          const respuesta = await fetch(
            `/api/resenas/${encodeURIComponent(resena.id)}`,
            {
              method: "DELETE",
              headers: { Authorization: `Bearer ${obtenerToken()}` },
            },
          );
          const datos = await respuesta.json();
          if (!respuesta.ok)
            throw new Error(datos.error || "No se pudo eliminar la reseña.");
          mostrarNotificacionGlobal(
            datos.mensaje || "Reseña eliminada correctamente.",
          );
          await recargar();
        } catch (error) {
          mostrarNotificacionGlobal(error.message, "error");
          eliminar.disabled = false;
        }
      });
      acciones.appendChild(eliminar);
    }

    tarjeta.appendChild(acciones);
  }

  return tarjeta;
}

async function renderizarSeccionResenas(libro, usuario) {
  const seccion = crearElemento("section", "seccion-resenas");
  seccion.id = "resenas";
  seccion.setAttribute("aria-labelledby", "titulo-resenas");

  const encabezado = crearElemento("div", "encabezado-resenas");
  encabezado.append(
    crearElemento("h2", null, "Opiniones de lectores"),
    crearElemento("p", "resenas-resumen", "Cargando valoraciones..."),
  );
  encabezado.querySelector("h2").id = "titulo-resenas";

  const contenido = crearElemento("div", "contenido-resenas");
  seccion.append(encabezado, contenido);
  contenedorDetalle.appendChild(seccion);

  let resenaPropia = null;

  const recargar = async () => {
    contenido.replaceChildren();
    encabezado.querySelector(".resenas-resumen").textContent =
      "Actualizando valoraciones...";

    try {
      const respuesta = await fetch(
        `/api/resenas/libro/${encodeURIComponent(libro.id)}`,
      );
      const datos = await respuesta.json();
      if (!respuesta.ok)
        throw new Error(datos.error || "No se pudieron cargar las reseñas.");
      if (!Array.isArray(datos.resenas))
        throw new Error("La respuesta de reseñas no es válida.");

      resenaPropia = null;
      if (usuario?.role === "READER" && obtenerToken()) {
        const respuestaPropia = await fetch(
          `/api/resenas/mis-resenas/${encodeURIComponent(libro.id)}`,
          { headers: { Authorization: `Bearer ${obtenerToken()}` } },
        );
        if (respuestaPropia.ok) {
          const datosPropios = await respuestaPropia.json();
          resenaPropia = datosPropios.resena || null;
        }
      }

      encabezado.querySelector(".resenas-resumen").textContent = datos.total
        ? `${datos.promedio.toFixed(1)} / 5 · ${datos.total} ${datos.total === 1 ? "valoración" : "valoraciones"}`
        : "Todavía no hay valoraciones.";

      if (usuario?.role === "READER") {
        if (resenaPropia) {
          const aviso = crearElemento(
            "p",
            "resena-aviso",
            "Ya compartiste tu opinión sobre este libro. Podés editarla o eliminarla.",
          );
          const formularioEdicion = crearFormularioResena(libro, recargar);
          formularioEdicion.hidden = true;
          contenido.append(aviso, formularioEdicion);        } else {
          contenido.appendChild(crearFormularioResena(libro, recargar));
        }
      } else if (!usuario) {
        const acceso = crearElemento("p", "resena-acceso");
        acceso.append(
          document.createTextNode(
            "Iniciá sesión como lector para dejar tu opinión. ",
          ),
        );
        const enlace = crearElemento("a", null, "Ingresar");
        enlace.href = "login.html";
        acceso.appendChild(enlace);
        contenido.appendChild(acceso);
      } else if (usuario.role === "ADMIN") {
        contenido.appendChild(
          crearElemento(
            "p",
            "resena-aviso",
            "Estás viendo las reseñas como administrador. Podés moderar publicaciones.",
          ),
        );
      }

      const lista = crearElemento("div", "lista-resenas");
      if (datos.resenas.length) {
        datos.resenas.forEach((resena) => {
          lista.appendChild(
            crearTarjetaResena(
              resena,
              usuario,
              resenaPropia?.id === resena.id,
              recargar,
            ),
          );
        });
      } else {
        lista.appendChild(
          crearElemento(
            "p",
            "resenas-vacias",
            "Sé el primero en compartir tu opinión sobre este libro.",
          ),
        );
      }
      contenido.appendChild(lista);
    } catch (error) {
      console.error("No se pudieron cargar las reseñas:", error);
      encabezado.querySelector(".resenas-resumen").textContent =
        "No se pudieron cargar las valoraciones.";
      contenido.appendChild(crearElemento("p", "resenas-error", error.message));
    }
  };

  await recargar();
  if (window.location.hash === "#resenas") {
    window.setTimeout(() => seccion.scrollIntoView({ behavior: "smooth", block: "start" }), 120);
  }
}

function crearFormularioResena(libro, recargar) {
  const formulario = crearElemento("form", "formulario-resena");
  formulario.id = "formulario-resena";

  const titulo = crearElemento("h3", null, "Dejá tu opinión");
  const grupoCalificacion = crearElemento("label", "resena-campo");
  grupoCalificacion.appendChild(crearElemento("span", null, "Tu calificación"));
  const select = document.createElement("select");
  select.name = "calificacion";
  select.required = true;
  [5, 4, 3, 2, 1].forEach((valor) => {
    const opcion = document.createElement("option");
    opcion.value = String(valor);
    opcion.textContent = `${valor} ${valor === 1 ? "estrella" : "estrellas"}`;
    select.appendChild(opcion);
  });
  grupoCalificacion.appendChild(select);

  const grupoComentario = crearElemento("label", "resena-campo");
  grupoComentario.appendChild(crearElemento("span", null, "Tu reseña"));
  const textarea = document.createElement("textarea");
  textarea.name = "comentario";
  textarea.required = true;
  textarea.minLength = 10;
  textarea.maxLength = 1200;
  textarea.rows = 4;
  textarea.placeholder =
    "¿Qué te pareció este libro? (entre 10 y 1200 caracteres)";
  grupoComentario.appendChild(textarea);

  const acciones = crearElemento("div", "resena-formulario-acciones");
  const enviar = crearElemento(
    "button",
    "resena-boton resena-boton-publicar",
    "Publicar reseña",
  );
  enviar.type = "submit";
  const cancelar = crearElemento(
    "button",
    "resena-boton resena-boton-cancelar resena-cancelar-edicion",
    "Cancelar edición",
  );
  cancelar.type = "button";
  cancelar.hidden = true;
  cancelar.addEventListener("click", () => {
    formulario.reset();
    delete formulario.dataset.resenaId;
    enviar.textContent = "Publicar reseña";
    titulo.textContent = "Dejá tu opinión";
    cancelar.hidden = true;
    formulario.hidden = true;
  });
  acciones.append(enviar, cancelar);

  const mensaje = crearElemento("p", "resena-formulario-mensaje");
  mensaje.setAttribute("role", "status");
  mensaje.setAttribute("aria-live", "polite");
  formulario.append(
    titulo,
    grupoCalificacion,
    grupoComentario,
    acciones,
    mensaje,
  );

  formulario.addEventListener("submit", async (evento) => {
    evento.preventDefault();
    if (!formulario.reportValidity()) return;

    const resenaId = formulario.dataset.resenaId;
    const token = obtenerToken();
    if (!token) {
      mensaje.textContent = "Tu sesión expiró. Iniciá sesión nuevamente.";
      return;
    }

    enviar.disabled = true;
    enviar.textContent = "Guardando...";
    mensaje.textContent = "";

    try {
      const respuesta = await fetch(
        resenaId
          ? `/api/resenas/${encodeURIComponent(resenaId)}`
          : `/api/resenas/${encodeURIComponent(libro.id)}`,
        {
          method: resenaId ? "PATCH" : "POST",
          headers: {
            "Content-Type": "application/json",
            Authorization: `Bearer ${token}`,
          },
          body: JSON.stringify({
            calificacion: Number(select.value),
            comentario: textarea.value.trim(),
          }),
        },
      );
      const datos = await respuesta.json();
      if (!respuesta.ok)
        throw new Error(datos.error || "No se pudo guardar la reseña.");

      mostrarNotificacionGlobal(
        datos.mensaje || "Reseña guardada correctamente.",
      );
      await recargar();
    } catch (error) {
      mensaje.textContent = error.message;
      mensaje.classList.add("resena-formulario-error");
      enviar.disabled = false;
      enviar.textContent = resenaId ? "Guardar cambios" : "Publicar reseña";
    }
  });

  return formulario;
}
