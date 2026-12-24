const contenedorDetalle = document.getElementById("detalle-libro");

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

function renderizarDetalleLibro(libro) {
  const reservado = estaReservado(libro.id);
  const disponible = Boolean(libro.disponible);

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
    disponible ? "Disponible" : "Prestado",
  );

  estado.append(etiquetaEstado, valorEstado);

  datos.append(anio, editorial, isbn, estado);

  // Sinopsis
  const sinopsis = crearElemento("section", "detalle-sinopsis");

  const tituloSinopsis = crearElemento("h2", null, "Sinopsis");

  const textoSinopsis = crearElemento("p", null, libro.sinopsis);

  sinopsis.append(tituloSinopsis, textoSinopsis);

  // Botón de reserva
  const boton = crearElemento(
    "button",
    "boton-reservar",
    reservado
      ? "Libro reservado"
      : disponible
        ? "Reservar libro"
        : "No disponible",
  );

  boton.id = "boton-reservar";
  boton.disabled = !disponible || reservado;

  informacion.append(genero, titulo, autor, datos, sinopsis, boton);

  detalle.append(contenedorPortada, informacion);

  contenedorDetalle.replaceChildren(detalle);

  configurarBotonReserva(libro);
}

function configurarBotonReserva(libro) {
  const boton = document.getElementById("boton-reservar");

  if (!boton || !libro.disponible || estaReservado(libro.id)) {
    return;
  }

  boton.addEventListener("click", () => {
    const reservaCreada = reservarLibro(libro.id);

    if (!reservaCreada) return;

    boton.textContent = "Libro reservado";
    boton.disabled = true;

    actualizarContadorReservas();
  });
}

async function iniciarDetalleLibro() {
  try {
    await cargarLibros();

    const libro = buscarLibro(obtenerIdLibro());

    if (!libro) {
      mostrarLibroNoEncontrado();
      return;
    }

    renderizarDetalleLibro(libro);
  } catch (error) {
    console.error("No se pudo cargar el detalle del libro:", error);
    mostrarErrorCarga(contenedorDetalle);
  }
}

iniciarDetalleLibro();
