const contenedorPrestamos = document.getElementById("contenedor-prestamos");

function obtenerLibrosReservados() {
  const reservas = obtenerReservas();

  return libros.filter((libro) => reservas.includes(libro.id));
}

function crearElementoPrestamo(etiqueta, clase, texto) {
  const elemento = document.createElement(etiqueta);

  if (clase) {
    elemento.classList.add(clase);
  }

  if (texto !== undefined && texto !== null) {
    elemento.textContent = texto;
  }

  return elemento;
}

function mostrarSinPrestamos() {
  const contenedor = crearElementoPrestamo("div", "sin-prestamos");

  const titulo = crearElementoPrestamo(
    "h2",
    null,
    "No tenés libros reservados",
  );

  const mensaje = crearElementoPrestamo(
    "p",
    null,
    "Explorá nuestro catálogo y encontrá tu próxima lectura.",
  );

  const enlace = crearElementoPrestamo("a", null, "Explorar catálogo");

  enlace.href = "catalogo.html";

  contenedor.append(titulo, mensaje, enlace);

  contenedorPrestamos.replaceChildren(contenedor);
}

function renderizarPrestamos(librosReservados) {
  if (librosReservados.length === 0) {
    mostrarSinPrestamos();
    return;
  }

  const fragmento = document.createDocumentFragment();

  librosReservados.forEach((libro) => {
    const tarjeta = crearElementoPrestamo("article", "tarjeta-prestamo");

    // Portada
    const contenedorPortada = crearElementoPrestamo("div", "portada-prestamo");

    const imagen = document.createElement("img");

    if (
      typeof libro.portada === "string" &&
      libro.portada.startsWith("/assets/img/")
    ) {
      imagen.src = libro.portada;
    }

    imagen.alt = `Portada de ${libro.titulo || "libro"}`;

    contenedorPortada.appendChild(imagen);

    // Información
    const informacion = crearElementoPrestamo("div", "informacion-prestamo");

    const estado = crearElementoPrestamo("span", "estado-reserva", "Reservado");

    const titulo = crearElementoPrestamo("h2", null, libro.titulo);

    const autor = crearElementoPrestamo("p", "autor", libro.autor);

    const genero = crearElementoPrestamo("p", "genero", libro.genero);

    // Acciones
    const acciones = crearElementoPrestamo("div", "acciones-prestamo");

    const enlace = crearElementoPrestamo("a", "boton-ver-libro", "Ver libro");

    enlace.href = `libro.html?id=${encodeURIComponent(libro.id)}`;

    const botonCancelar = crearElementoPrestamo(
      "button",
      "boton-cancelar",
      "Cancelar reserva",
    );

    botonCancelar.type = "button";
    botonCancelar.dataset.id = libro.id;

    acciones.append(enlace, botonCancelar);

    informacion.append(estado, titulo, autor, genero, acciones);

    tarjeta.append(contenedorPortada, informacion);

    fragmento.appendChild(tarjeta);
  });

  contenedorPrestamos.replaceChildren(fragmento);

  configurarBotonesCancelar();
}

function configurarBotonesCancelar() {
  const botones = contenedorPrestamos.querySelectorAll(".boton-cancelar");

  botones.forEach((boton) => {
    boton.addEventListener("click", () => {
      cancelarReserva(boton.dataset.id);

      actualizarContadorReservas();

      iniciarPrestamos();
    });
  });
}

async function iniciarPrestamos() {
  if (!contenedorPrestamos) return;

  const mensajeCarga = crearElementoPrestamo(
    "p",
    "estado-carga",
    "Cargando tus préstamos...",
  );

  contenedorPrestamos.replaceChildren(mensajeCarga);

  try {
    await cargarLibros();

    renderizarPrestamos(obtenerLibrosReservados());

    actualizarResumenPrestamos();
  } catch (error) {
    console.error("No se pudieron cargar los préstamos:", error);

    mostrarErrorCarga(contenedorPrestamos);
  }
}

function actualizarResumenPrestamos() {
  const contadorResumen = document.getElementById("contador-resumen");

  if (contadorResumen) {
    contadorResumen.textContent = obtenerCantidadReservas();
  }
}

iniciarPrestamos();
