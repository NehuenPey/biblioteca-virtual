const contenedorDetalle = document.getElementById("detalle-libro");

let ejemplarDisponibleId = null;
let solicitudEnProceso = false;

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
    elemento.classList.add(clase);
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

  return (
    datos.ejemplares.find((ejemplar) => ejemplar.disponible === true) ?? null
  );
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
  const disponible = Boolean(ejemplarDisponibleId);

  const detalle = crearElemento("div", "detalle-contenido");

  // Portada
  const contenedorPortada = crearElemento("div", "detalle-portada");

  const imagen = document.createElement("img");

  if (
    typeof libro.portada === "string" &&
    libro.portada.startsWith("/assets/img/")
  ) {
    imagen.src = libro.portada;
  }

  imagen.alt = `Portada de ${libro.titulo || "libro"}`;

  contenedorPortada.appendChild(imagen);

  // Información del libro
  const informacion = crearElemento("article", "detalle-informacion");

  const genero = crearElemento("span", "detalle-genero", libro.genero);

  const titulo = crearElemento("h1", null, libro.titulo);

  const autor = crearElemento("p", "detalle-autor", libro.autor);

  // Datos bibliográficos
  const datos = crearElemento("div", "detalle-datos");

  const anio = crearElemento("p");
  anio.append(
    crearElemento("strong", null, "Año de publicación: "),
    document.createTextNode(libro.anio ?? "No disponible"),
  );

  const editorial = crearElemento("p");
  editorial.append(
    crearElemento("strong", null, "Editorial: "),
    document.createTextNode(libro.editorial ?? "No disponible"),
  );

  const isbn = crearElemento("p");
  isbn.append(
    crearElemento("strong", null, "ISBN: "),
    document.createTextNode(libro.isbn ?? "No disponible"),
  );

  const estado = crearElemento("p");
  const etiquetaEstado = crearElemento("strong", null, "Estado: ");

  const valorEstado = crearElemento(
    "span",
    disponible ? "disponible" : "prestado",
    disponible ? "Disponible" : "No disponible",
  );

  estado.append(etiquetaEstado, valorEstado);

  datos.append(anio, editorial, isbn, estado);

  // Sinopsis
  const sinopsis = crearElemento("section", "detalle-sinopsis");

  const tituloSinopsis = crearElemento("h2", null, "Sinopsis");

  const textoSinopsis = crearElemento("p", null, libro.sinopsis);

  sinopsis.append(tituloSinopsis, textoSinopsis);

  // Solicitud de préstamo
  const boton = crearElemento(
    "button",
    "boton-reservar",
    disponible ? "Solicitar préstamo" : "No disponible",
  );

  boton.id = "boton-reservar";
  boton.disabled = !disponible;

  const mensaje = crearElemento("p", "mensaje-prestamo");
  mensaje.id = "mensaje-prestamo";
  mensaje.setAttribute("role", "status");
  mensaje.setAttribute("aria-live", "polite");

  if (usuario?.role === "ADMIN") {
    boton.hidden = true;
    mensaje.textContent = "La gestión de préstamos está reservada para lectores.";
  }

  informacion.append(genero, titulo, autor, datos, sinopsis, boton, mensaje);

  detalle.append(contenedorPortada, informacion);

  contenedorDetalle.replaceChildren(detalle);

  configurarBotonReserva();
}

function configurarBotonReserva() {
  const boton = document.getElementById("boton-reservar");

  if (!boton || !ejemplarDisponibleId || obtenerUsuario()?.role === "ADMIN") return;

  boton.addEventListener("click", solicitarPrestamo);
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

    const ejemplar = await obtenerEjemplarDisponible(libro.id);

    ejemplarDisponibleId = ejemplar ? ejemplar.id : null;

    renderizarDetalleLibro(libro, usuario);
  } catch (error) {
    console.error("No se pudo cargar el detalle del libro:", error);
    mostrarErrorCarga(contenedorDetalle);
  }
}

iniciarDetalleLibro();
