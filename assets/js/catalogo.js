const contenedorLibros = document.getElementById("contenedor-libros");
const buscadorLibros = document.getElementById("buscador-libros");
const filtroGenero = document.getElementById("filtro-genero");
const filtroDisponibilidad = document.getElementById("filtro-disponibilidad");
const ordenCatalogo = document.getElementById("orden-catalogo");
const botonLimpiar = document.getElementById("limpiar-filtros");
const resumenResultados = document.getElementById("resumen-resultados");
const totalLibros = document.getElementById("total-libros");
const paginacion = document.getElementById("paginacion");

const LIBROS_POR_PAGINA = 8;
let paginaActual = 1;
let librosFiltrados = [];
let favoritosUsuario = new Set();

const PARAMETROS_URL = {
  busqueda: "q",
  genero: "genero",
  disponibilidad: "disponibilidad",
  orden: "orden",
  pagina: "pagina",
};

const ORDENES_VALIDOS = [
  "titulo-asc",
  "titulo-desc",
  "autor-asc",
  "anio-desc",
  "anio-asc",
];

async function cargarFavoritosUsuario() {
  const usuario = await obtenerPerfil();
  const token = obtenerToken();

  favoritosUsuario.clear();

  if (usuario?.role !== "READER" || !token) {
    return;
  }

  try {
    const respuesta = await fetch("/api/favoritos", {
      headers: {
        Authorization: `Bearer ${token}`,
      },
    });

    if (!respuesta.ok) {
      throw new Error(`Error al cargar favoritos: ${respuesta.status}`);
    }

    const datos = await respuesta.json();

    if (!Array.isArray(datos.favoritos)) {
      throw new Error("La respuesta de favoritos no es válida.");
    }

    favoritosUsuario = new Set(
      datos.favoritos.map((favorito) => favorito.bookId),
    );
  } catch (error) {
    console.error("No se pudieron cargar los favoritos:", error);
    mostrarNotificacionGlobal("No pudimos cargar tus favoritos.", "error");
  }
}

function leerEstadoURL() {
  const parametros = new URLSearchParams(window.location.search);

  buscadorLibros.value = parametros.get(PARAMETROS_URL.busqueda) || "";
  filtroGenero.value = parametros.get(PARAMETROS_URL.genero) || "";

  filtroDisponibilidad.value = ["disponible", "prestado"].includes(
    parametros.get(PARAMETROS_URL.disponibilidad),
  )
    ? parametros.get(PARAMETROS_URL.disponibilidad)
    : "";

  const ordenURL = parametros.get(PARAMETROS_URL.orden);

  ordenCatalogo.value = ORDENES_VALIDOS.includes(ordenURL)
    ? ordenURL
    : "titulo-asc";

  const paginaURL = Number.parseInt(parametros.get(PARAMETROS_URL.pagina), 10);

  paginaActual = Number.isInteger(paginaURL) && paginaURL > 0 ? paginaURL : 1;
}

function actualizarURL() {
  const parametros = new URLSearchParams();

  if (buscadorLibros.value.trim()) {
    parametros.set(PARAMETROS_URL.busqueda, buscadorLibros.value.trim());
  }

  if (filtroGenero.value) {
    parametros.set(PARAMETROS_URL.genero, filtroGenero.value);
  }

  if (filtroDisponibilidad.value) {
    parametros.set(PARAMETROS_URL.disponibilidad, filtroDisponibilidad.value);
  }

  if (ordenCatalogo.value !== "titulo-asc") {
    parametros.set(PARAMETROS_URL.orden, ordenCatalogo.value);
  }

  if (paginaActual > 1) {
    parametros.set(PARAMETROS_URL.pagina, String(paginaActual));
  }

  const query = parametros.toString();

  const nuevaURL = query
    ? `${window.location.pathname}?${query}`
    : window.location.pathname;

  window.history.replaceState({}, "", nuevaURL);
}

function aplicarEstadoURL() {
  leerEstadoURL();

  // Si el género de la URL ya no existe en el catálogo, se descarta.
  const existeGenero = [...filtroGenero.options].some(
    (opcion) => opcion.value === filtroGenero.value,
  );

  if (!existeGenero) {
    filtroGenero.value = "";
  }

  librosFiltrados = obtenerLibrosFiltrados();

  const totalPaginas = Math.ceil(librosFiltrados.length / LIBROS_POR_PAGINA);

  paginaActual = totalPaginas ? Math.min(paginaActual, totalPaginas) : 1;

  renderizarLibros();
  actualizarURL();
}

function normalizarTexto(valor = "") {
  return String(valor)
    .normalize("NFD")
    .replace(/[\u0300-\u036f]/g, "")
    .toLocaleLowerCase("es")
    .trim();
}

function mostrarEstado(mensaje, tipo = "info", permitirReintento = false) {
  const estado = document.createElement("p");
  estado.classList.add("estado-carga", `estado-${tipo}`);
  estado.textContent = mensaje;
  estado.setAttribute("role", tipo === "error" ? "alert" : "status");

  if (!permitirReintento) {
    contenedorLibros.replaceChildren(estado);
    return;
  }

  const reintentar = document.createElement("button");
  reintentar.type = "button";
  reintentar.className = "boton-secundario";
  reintentar.textContent = "Reintentar";
  reintentar.addEventListener("click", iniciarCatalogo, { once: true });
  contenedorLibros.replaceChildren(estado, reintentar);
}

function cargarOpcionesGenero(listaLibros) {
  const generoSeleccionado = filtroGenero.value;
  const generos = [
    ...new Set(listaLibros.map((libro) => libro.genero).filter(Boolean)),
  ].sort((a, b) => a.localeCompare(b, "es"));

  const opcionPredeterminada = document.createElement("option");

  opcionPredeterminada.value = "";
  opcionPredeterminada.textContent = "Todos los géneros";

  const fragmento = document.createDocumentFragment();

  fragmento.appendChild(opcionPredeterminada);

  generos.forEach((genero) => {
    const opcion = document.createElement("option");

    opcion.value = genero;
    opcion.textContent = genero;

    fragmento.appendChild(opcion);
  });

  filtroGenero.replaceChildren(fragmento);
  filtroGenero.value = generos.includes(generoSeleccionado) ? generoSeleccionado : "";
}

function obtenerLibrosFiltrados() {
  const busqueda = normalizarTexto(buscadorLibros.value);
  const generoSeleccionado = filtroGenero.value;
  const disponibilidadSeleccionada = filtroDisponibilidad.value;

  const resultados = libros.filter((libro) => {
    const coincideBusqueda = [
      libro.titulo,
      libro.autor,
      libro.genero,
      libro.isbn,
    ].some((dato) => normalizarTexto(dato).includes(busqueda));

    const coincideGenero =
      !generoSeleccionado || libro.genero === generoSeleccionado;

    const coincideDisponibilidad =
      !disponibilidadSeleccionada ||
      (disponibilidadSeleccionada === "disponible" && libro.disponible) ||
      (disponibilidadSeleccionada === "prestado" && !libro.disponible);

    return coincideBusqueda && coincideGenero && coincideDisponibilidad;
  });

  return ordenarLibros(resultados);
}

function ordenarLibros(lista) {
  const orden = ordenCatalogo.value;
  const copia = [...lista];

  const compararTitulo = (a, b) => a.titulo.localeCompare(b.titulo, "es");
  const compararAnio = (a, b, descendente = false) => {
    const anioA = Number(a.anio) || null;
    const anioB = Number(b.anio) || null;
    if (anioA === null && anioB === null) return compararTitulo(a, b);
    if (anioA === null) return 1;
    if (anioB === null) return -1;
    return (descendente ? anioB - anioA : anioA - anioB) || compararTitulo(a, b);
  };

  const comparadores = {
    "titulo-asc": compararTitulo,
    "titulo-desc": (a, b) => compararTitulo(b, a),
    "autor-asc": (a, b) => a.autor.localeCompare(b.autor, "es") || compararTitulo(a, b),
    "anio-desc": (a, b) => compararAnio(a, b, true),
    "anio-asc": (a, b) => compararAnio(a, b),
  };

  return copia.sort(comparadores[orden] || comparadores["titulo-asc"]);
}

function crearTarjetaLibro(libro) {
  const tarjeta = document.createElement("article");
  tarjeta.classList.add("tarjeta-libro");

  // Enlace principal
  const enlace = document.createElement("a");
  enlace.href = `libro.html?id=${encodeURIComponent(libro.id)}`;
  enlace.classList.add("tarjeta-enlace");

  // Portada
  const contenedorPortada = document.createElement("div");
  contenedorPortada.classList.add("portada-libro");

  const imagen = document.createElement("img");

  imagen.alt = `Portada de ${libro.titulo || "libro"}`;
  imagen.loading = "lazy";
  imagen.decoding = "async";

  const mostrarPortadaAusente = () => {
    imagen.remove();
    if (contenedorPortada.querySelector(".portada-sin-imagen")) return;
    const fallback = document.createElement("span");
    fallback.className = "portada-sin-imagen";
    fallback.textContent = "Sin portada disponible";
    contenedorPortada.appendChild(fallback);
  };

  imagen.addEventListener("error", mostrarPortadaAusente, { once: true });
  contenedorPortada.appendChild(imagen);

  if (typeof libro.portada === "string" &&
      (libro.portada.startsWith("/assets/img/") ||
       libro.portada.startsWith("https://") ||
       libro.portada.startsWith("data:image/"))) {
    imagen.src = libro.portada;
  } else {
    mostrarPortadaAusente();
  }

  // Información
  const informacion = document.createElement("div");
  informacion.classList.add("informacion-libro");

  const titulo = document.createElement("h2");
  titulo.textContent = libro.titulo ?? "";

  const autor = document.createElement("p");
  autor.classList.add("autor");
  autor.textContent = libro.autor ?? "";

  const genero = document.createElement("p");
  genero.classList.add("genero");
  genero.textContent = libro.genero ?? "";

  const estado = document.createElement("span");

  if (libro.disponible) {
    estado.classList.add("disponible");
    estado.textContent = "Disponible";
  } else {
    estado.classList.add("prestado");
    estado.textContent = "No disponible";
  }

  const stock = document.createElement("p");
  stock.classList.add("stock-libro");
  const unidadesDisponibles = Number(libro.stockDisponible) || 0;
  stock.textContent = `${unidadesDisponibles} ${unidadesDisponibles === 1 ? "ejemplar disponible" : "ejemplares disponibles"}`;
  if (Number(libro.stockDisponible || 0) > 0 && Number(libro.stockDisponible || 0) <= 10) {
    const alertaStock = document.createElement("span");
    alertaStock.className = "etiqueta-ultimas-unidades";
    alertaStock.textContent = "Últimas 10 unidades";
    informacion.appendChild(alertaStock);
  }
  informacion.append(titulo, autor, genero, estado, stock);
  enlace.append(contenedorPortada, informacion);
  tarjeta.appendChild(enlace);

  // Botón de favoritos: solo para lectores autenticados
  if (obtenerUsuario()?.role === "READER") {
    const botonFavorito = document.createElement("button");
    botonFavorito.type = "button";
    botonFavorito.classList.add("boton-favorito");

    const esFavorito = favoritosUsuario.has(libro.id);

    botonFavorito.textContent = esFavorito
      ? "Quitar de favoritos"
      : "Agregar a favoritos";

    botonFavorito.setAttribute("aria-pressed", String(esFavorito));
    botonFavorito.setAttribute(
      "aria-label",
      `${botonFavorito.textContent}: ${libro.titulo}`,
    );

    botonFavorito.addEventListener("click", () => {
      gestionarFavorito(libro.id, botonFavorito);
    });

    tarjeta.appendChild(botonFavorito);
  }

  return tarjeta;
}

function configurarAltaLibro() {
  if (
    obtenerUsuario()?.role !== "ADMIN" ||
    !resumenResultados?.parentElement ||
    document.getElementById("boton-agregar-libro")
  ) {
    return;
  }

  const boton = document.createElement("button");
  boton.id = "boton-agregar-libro";
  boton.type = "button";
  boton.className = "boton-principal boton-agregar-libro";
  boton.textContent = "Agregar libro";
  boton.setAttribute("aria-haspopup", "dialog");
  boton.addEventListener("click", abrirFormularioAltaLibro);
  resumenResultados.parentElement.appendChild(boton);
}

function crearCampoAltaLibro({ etiqueta, nombre, tipo = "text", requerido = false, maxLength, min, max, valor }) {
  const grupo = document.createElement("label");
  grupo.className = "editor-libro-campo";

  const texto = document.createElement("span");
  texto.textContent = etiqueta;

  const input = document.createElement("input");
  input.name = nombre;
  input.type = tipo;
  input.required = requerido;
  if (maxLength) input.maxLength = maxLength;
  if (min !== undefined) input.min = String(min);
  if (max !== undefined) input.max = String(max);
  if (valor !== undefined) input.value = String(valor);
  if (tipo === "number") input.step = "1";

  grupo.append(texto, input);
  return grupo;
}

function leerArchivoComoDataURL(archivo) {
  return new Promise((resolve, reject) => {
    const lector = new FileReader();
    lector.onload = () => resolve(String(lector.result));
    lector.onerror = () => reject(new Error("No se pudo leer la imagen seleccionada."));
    lector.onabort = () => reject(new Error("Se canceló la lectura de la imagen."));
    lector.readAsDataURL(archivo);
  });
}

function abrirFormularioAltaLibro() {
  document.getElementById("modal-alta-libro")?.remove();

  const modal = document.createElement("dialog");
  modal.id = "modal-alta-libro";
  modal.className = "modal-editor-libro";
  modal.setAttribute("aria-labelledby", "titulo-alta-libro");

  const form = document.createElement("form");
  form.className = "editor-libro-formulario";
  form.noValidate = false;

  const titulo = document.createElement("h2");
  titulo.id = "titulo-alta-libro";
  titulo.textContent = "Agregar un libro";
  form.appendChild(titulo);

  const campos = [
    { etiqueta: "Título *", nombre: "titulo", requerido: true, maxLength: 180 },
    { etiqueta: "Autor *", nombre: "autor", requerido: true, maxLength: 160 },
    { etiqueta: "Género *", nombre: "genero", requerido: true, maxLength: 80 },
    { etiqueta: "Editorial", nombre: "editorial", maxLength: 120 },
    { etiqueta: "ISBN", nombre: "isbn", maxLength: 32 },
    { etiqueta: "Año de publicación", nombre: "anio", tipo: "number", min: 0, max: new Date().getFullYear() + 1 },
    { etiqueta: "Cantidad de ejemplares a ingresar *", nombre: "stock", tipo: "number", requerido: true, min: 0, max: 5000, valor: 1 },
  ];

  campos.forEach((configuracion) => {
    const campo = crearCampoAltaLibro(configuracion);
    if (configuracion.nombre === "stock") {
      const ayuda = document.createElement("small");
      ayuda.className = "editor-libro-ayuda-stock";
      ayuda.textContent = "Indicá cuántas copias físicas recibiste. Papiro creará automáticamente un ejemplar por unidad, con código único y estado disponible.";
      campo.appendChild(ayuda);
    }
    form.appendChild(campo);
  });

  const grupoSinopsis = document.createElement("label");
  grupoSinopsis.className = "editor-libro-campo";
  const textoSinopsis = document.createElement("span");
  textoSinopsis.textContent = "Sinopsis";
  const sinopsis = document.createElement("textarea");
  sinopsis.name = "sinopsis";
  sinopsis.maxLength = 5000;
  sinopsis.rows = 4;
  sinopsis.placeholder = "Descripción breve del libro (opcional)";
  grupoSinopsis.append(textoSinopsis, sinopsis);
  form.appendChild(grupoSinopsis);

  const grupoPortada = document.createElement("label");
  grupoPortada.className = "editor-libro-campo";
  const textoPortada = document.createElement("span");
  textoPortada.textContent = "Portada (JPG, PNG o WebP; máximo 1 MB)";
  const archivo = document.createElement("input");
  archivo.type = "file";
  archivo.name = "portadaArchivo";
  archivo.accept = "image/jpeg,image/png,image/webp";
  grupoPortada.append(textoPortada, archivo);
  form.appendChild(grupoPortada);

  const preview = document.createElement("img");
  preview.className = "alta-libro-preview";
  preview.alt = "Vista previa de la portada seleccionada";
  preview.hidden = true;
  form.appendChild(preview);

  let portadaData = null;
  let leyendoPortada = false;
  archivo.addEventListener("change", async () => {
    const file = archivo.files?.[0];
    portadaData = null;
    preview.removeAttribute("src");
    preview.hidden = true;
    if (!file) return;

    const tiposPermitidos = ["image/jpeg", "image/png", "image/webp"];
    if (!tiposPermitidos.includes(file.type) || file.size > 1024 * 1024) {
      archivo.value = "";
      mostrarNotificacionGlobal("Elegí una imagen JPG, PNG o WebP de hasta 1 MB.", "error");
      return;
    }

    archivo.disabled = true;
    leyendoPortada = true;
    try {
      portadaData = await leerArchivoComoDataURL(file);
      preview.src = portadaData;
      preview.hidden = false;
    } catch (error) {
      archivo.value = "";
      mostrarNotificacionGlobal(error.message, "error");
    } finally {
      leyendoPortada = false;
      archivo.disabled = false;
    }
  });

  const mensaje = document.createElement("p");
  mensaje.className = "editor-libro-mensaje";
  mensaje.setAttribute("role", "status");
  mensaje.setAttribute("aria-live", "polite");

  const acciones = document.createElement("div");
  acciones.className = "editor-libro-acciones";

  const cancelar = document.createElement("button");
  cancelar.type = "button";
  cancelar.className = "boton-secundario";
  cancelar.textContent = "Cancelar";
  cancelar.addEventListener("click", () => modal.close());

  const guardar = document.createElement("button");
  guardar.type = "submit";
  guardar.className = "boton-principal";
  guardar.textContent = "Crear libro";

  acciones.append(cancelar, guardar);
  form.append(mensaje, acciones);

  let enviando = false;
  form.addEventListener("submit", async (event) => {
    event.preventDefault();
    if (enviando || !form.reportValidity()) return;
    if (leyendoPortada) {
      mensaje.textContent = "Esperá a que termine de cargarse la portada.";
      return;
    }

    const token = obtenerToken();
    if (!token) {
      mensaje.textContent = "Tu sesión expiró. Iniciá sesión nuevamente.";
      mensaje.classList.add("editor-libro-mensaje-error");
      return;
    }

    const datos = Object.fromEntries(new FormData(form).entries());
    delete datos.portadaArchivo;
    datos.titulo = datos.titulo.trim();
    datos.autor = datos.autor.trim();
    datos.genero = datos.genero.trim();
    datos.editorial = datos.editorial.trim() || null;
    datos.isbn = datos.isbn.trim() || null;
    datos.sinopsis = datos.sinopsis.trim() || null;
    datos.anio = datos.anio === "" ? null : Number(datos.anio);
    datos.stock = Number(datos.stock);
    datos.portada = portadaData;

    if (!Number.isInteger(datos.stock) || datos.stock < 0 || datos.stock > 5000) {
      mensaje.textContent = "El stock debe ser un número entero entre 0 y 5000.";
      mensaje.classList.add("editor-libro-mensaje-error");
      return;
    }

    enviando = true;
    guardar.disabled = true;
    cancelar.disabled = true;
    archivo.disabled = true;
    guardar.textContent = "Creando...";
    mensaje.classList.remove("editor-libro-mensaje-error");
    mensaje.textContent = "Guardando el libro y sus ejemplares...";

    try {
      const respuesta = await fetch("/api/libros", {
        method: "POST",
        headers: {
          "Content-Type": "application/json",
          Authorization: `Bearer ${token}`,
        },
        body: JSON.stringify(datos),
      });
      const resultado = await respuesta.json().catch(() => ({}));
      if (!respuesta.ok) {
        throw new Error(resultado.error || "No se pudo crear el libro.");
      }

      libros.push(resultado);
      if (totalLibros) totalLibros.textContent = String(libros.length);
      cargarOpcionesGenero(libros);
      aplicarFiltros();
      modal.close();
      mostrarNotificacionGlobal(`Libro creado correctamente con ${resultado.stockTotal} ejemplares.`);
    } catch (error) {
      mensaje.textContent = error.message || "Ocurrió un error al crear el libro.";
      mensaje.classList.add("editor-libro-mensaje-error");
      guardar.disabled = false;
      cancelar.disabled = false;
      archivo.disabled = false;
      guardar.textContent = "Crear libro";
      enviando = false;
    }
  });

  modal.appendChild(form);
  modal.addEventListener("click", (event) => {
    if (event.target === modal && !enviando) modal.close();
  });
  modal.addEventListener("cancel", (event) => {
    if (enviando) event.preventDefault();
  });
  modal.addEventListener("close", () => modal.remove(), { once: true });

  document.body.appendChild(modal);
  modal.showModal();
}
async function gestionarFavorito(bookId, boton) {
  const token = obtenerToken();

  if (!token) {
    mostrarNotificacionGlobal(
      "Iniciá sesión para administrar tus favoritos.",
      "error",
    );
    return;
  }

  const yaEsFavorito = favoritosUsuario.has(bookId);

  boton.disabled = true;

  try {
    const respuesta = await fetch(
      `/api/favoritos/${encodeURIComponent(bookId)}`,
      {
        method: yaEsFavorito ? "DELETE" : "POST",
        headers: {
          Authorization: `Bearer ${token}`,
        },
      },
    );

    const datos = await respuesta.json();

    if (!respuesta.ok) {
      throw new Error(datos.error || "No se pudo actualizar el favorito.");
    }

    if (yaEsFavorito) {
      favoritosUsuario.delete(bookId);
    } else {
      favoritosUsuario.add(bookId);
    }

    const esFavorito = favoritosUsuario.has(bookId);

    boton.textContent = esFavorito
      ? "Quitar de favoritos"
      : "Agregar a favoritos";

    boton.setAttribute("aria-pressed", String(esFavorito));
    boton.setAttribute(
      "aria-label",
      `${boton.textContent}: ${boton.closest(".tarjeta-libro")?.querySelector("h2")?.textContent || "libro"}`,
    );

    mostrarNotificacionGlobal(
      esFavorito
        ? "Libro agregado a favoritos."
        : "Libro eliminado de favoritos.",
    );
  } catch (error) {
    console.error("Error al gestionar favorito:", error);
    mostrarNotificacionGlobal(error.message, "error");
  } finally {
    boton.disabled = false;
  }
}

function renderizarLibros() {
  const totalResultados = librosFiltrados.length;

  const totalPaginas = Math.ceil(totalResultados / LIBROS_POR_PAGINA);

  if (totalResultados === 0) {
    mostrarEstado(
      "No encontramos libros con esos criterios. Probá modificar o limpiar los filtros.",
    );

    resumenResultados.textContent = "No hay resultados para mostrar.";

    paginacion.hidden = true;
    paginacion.replaceChildren();

    return;
  }

  if (paginaActual > totalPaginas) {
    paginaActual = totalPaginas;
  }

  const inicio = (paginaActual - 1) * LIBROS_POR_PAGINA;

  const librosPagina = librosFiltrados.slice(
    inicio,
    inicio + LIBROS_POR_PAGINA,
  );

  const fragmento = document.createDocumentFragment();

  librosPagina.forEach((libro) => {
    fragmento.appendChild(crearTarjetaLibro(libro));
  });

  contenedorLibros.replaceChildren(fragmento);

  const desde = inicio + 1;

  const hasta = Math.min(inicio + LIBROS_POR_PAGINA, totalResultados);

  resumenResultados.textContent = `Mostrando ${desde}–${hasta} de ${totalResultados} ${
    totalResultados === 1 ? "libro" : "libros"
  }`;

  renderizarPaginacion(totalPaginas);
}

function renderizarPaginacion(totalPaginas) {
  paginacion.replaceChildren();

  if (totalPaginas <= 1) {
    paginacion.hidden = true;
    return;
  }

  paginacion.hidden = false;

  const crearBoton = (
    texto,
    pagina,
    etiqueta,
    deshabilitado = false,
    activo = false,
  ) => {
    const boton = document.createElement("button");

    boton.type = "button";
    boton.className = activo ? "pagina-boton activo" : "pagina-boton";

    boton.textContent = texto;
    boton.setAttribute("aria-label", etiqueta);

    if (activo) {
      boton.setAttribute("aria-current", "page");
    }

    boton.disabled = deshabilitado;

    boton.addEventListener("click", () => {
      paginaActual = pagina;

      renderizarLibros();
      actualizarURL();

      paginacion.scrollIntoView({
        behavior: "smooth",
        block: "nearest",
      });
    });

    return boton;
  };

  const agregarSeparador = () => {
    const separador = document.createElement("span");

    separador.className = "pagina-separador";
    separador.textContent = "…";
    separador.setAttribute("aria-hidden", "true");

    paginacion.appendChild(separador);
  };

  paginacion.appendChild(
    crearBoton(
      "Anterior",
      paginaActual - 1,
      "Ir a la página anterior",
      paginaActual === 1,
    ),
  );

  // Siempre muestra primera y última, más la página actual y sus vecinas.
  const paginasVisibles = [];

  for (let pagina = 1; pagina <= totalPaginas; pagina += 1) {
    if (
      pagina === 1 ||
      pagina === totalPaginas ||
      Math.abs(pagina - paginaActual) <= 1
    ) {
      paginasVisibles.push(pagina);
    }
  }

  let paginaAnterior = 0;

  paginasVisibles.forEach((pagina) => {
    if (paginaAnterior && pagina - paginaAnterior > 1) {
      agregarSeparador();
    }

    paginacion.appendChild(
      crearBoton(
        String(pagina),
        pagina,
        `Ir a la página ${pagina}`,
        false,
        pagina === paginaActual,
      ),
    );

    paginaAnterior = pagina;
  });

  paginacion.appendChild(
    crearBoton(
      "Siguiente",
      paginaActual + 1,
      "Ir a la página siguiente",
      paginaActual === totalPaginas,
    ),
  );
}

function aplicarFiltros() {
  paginaActual = 1;

  librosFiltrados = obtenerLibrosFiltrados();

  renderizarLibros();
  actualizarURL();
}

function limpiarFiltros() {
  buscadorLibros.value = "";
  filtroGenero.value = "";
  filtroDisponibilidad.value = "";
  ordenCatalogo.value = "titulo-asc";

  aplicarFiltros();

  buscadorLibros.focus();
}

buscadorLibros.addEventListener("input", aplicarFiltros);
filtroGenero.addEventListener("change", aplicarFiltros);
filtroDisponibilidad.addEventListener("change", aplicarFiltros);
ordenCatalogo.addEventListener("change", aplicarFiltros);
botonLimpiar.addEventListener("click", limpiarFiltros);

window.addEventListener("popstate", () => {
  aplicarEstadoURL();
});

async function iniciarCatalogo() {
  mostrarEstado("Cargando catálogo...");
  resumenResultados.textContent = "Cargando libros...";

  try {
    const librosCargados = await cargarLibros();

    totalLibros.textContent = librosCargados.length;

    cargarOpcionesGenero(librosCargados);

    await cargarFavoritosUsuario();
    configurarAltaLibro();

    aplicarEstadoURL();
  } catch (error) {
    console.error("Error al iniciar el catálogo:", error);
    mostrarEstado("No se pudo cargar el catálogo. Comprobá la conexión e intentá nuevamente.", "error", true);
    resumenResultados.textContent = "Error al cargar los libros.";
  }
}

iniciarCatalogo();
