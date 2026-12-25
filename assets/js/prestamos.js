const contenedorPrestamos = document.getElementById("contenedor-prestamos");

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

  if (clase) {
    elemento.classList.add(clase);
  }

  if (texto !== undefined && texto !== null) {
    elemento.textContent = texto;
  }

  return elemento;
}

function formatearFecha(fecha) {
  if (!fecha) return "No disponible";

  const fechaValida = new Date(fecha);

  if (Number.isNaN(fechaValida.getTime())) {
    return "No disponible";
  }

  return new Intl.DateTimeFormat("es-AR", {
    day: "2-digit",
    month: "2-digit",
    year: "numeric",
  }).format(fechaValida);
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

function mostrarSinPrestamos() {
  const contenedor = crearElementoPrestamo("div", "sin-prestamos");

  const titulo = crearElementoPrestamo(
    "h2",
    null,
    "No tenés préstamos registrados",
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

function crearDatoPrestamo(etiqueta, valor) {
  const elemento = crearElementoPrestamo("p");

  elemento.append(
    crearElementoPrestamo("strong", null, `${etiqueta}: `),
    document.createTextNode(valor),
  );

  return elemento;
}

function renderizarPrestamos(prestamos) {
  if (prestamos.length === 0) {
    mostrarSinPrestamos();
    return;
  }

  const fragmento = document.createDocumentFragment();

  prestamos.forEach((prestamo) => {
    const libro = prestamo.bookCopy?.book;

    if (!libro) return;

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

    const estado = crearElementoPrestamo(
      "span",
      "estado-reserva",
      ESTADOS_PRESTAMO[prestamo.estado] || "Estado desconocido",
    );

    estado.classList.add(`estado-${obtenerClaseEstado(prestamo.estado)}`);

    const titulo = crearElementoPrestamo("h2", null, libro.titulo);

    const autor = crearElementoPrestamo("p", "autor", libro.autor);

    const inventario = crearDatoPrestamo(
      "Código de inventario",
      prestamo.bookCopy.codigoInventario || "No disponible",
    );

    const fechaSolicitud = crearDatoPrestamo(
      "Fecha de solicitud",
      formatearFecha(prestamo.fechaSolicitud),
    );

    informacion.append(estado, titulo, autor, inventario, fechaSolicitud);

    if (prestamo.fechaPrestamo) {
      informacion.appendChild(
        crearDatoPrestamo(
          "Fecha de préstamo",
          formatearFecha(prestamo.fechaPrestamo),
        ),
      );
    }

    if (prestamo.fechaVencimiento) {
      informacion.appendChild(
        crearDatoPrestamo(
          "Fecha de vencimiento",
          formatearFecha(prestamo.fechaVencimiento),
        ),
      );
    }

    if (prestamo.fechaDevolucion) {
      informacion.appendChild(
        crearDatoPrestamo(
          "Fecha de devolución",
          formatearFecha(prestamo.fechaDevolucion),
        ),
      );
    }

    // Acciones
    const acciones = crearElementoPrestamo("div", "acciones-prestamo");

    const enlace = crearElementoPrestamo("a", "boton-ver-libro", "Ver libro");

    enlace.href = `libro.html?id=${encodeURIComponent(libro.id)}`;

    acciones.appendChild(enlace);

    if (prestamo.estado === "APPROVED") {
      const botonCancelar = crearElementoPrestamo(
        "button",
        "boton-cancelar-prestamo",
        "Cancelar solicitud",
      );

      botonCancelar.type = "button";

      botonCancelar.addEventListener("click", () => {
        cancelarPrestamo(prestamo.id, botonCancelar);
      });

      acciones.appendChild(botonCancelar);
    }

    informacion.appendChild(acciones);

    tarjeta.append(contenedorPortada, informacion);

    fragmento.appendChild(tarjeta);
  });

  contenedorPrestamos.replaceChildren(fragmento);
}

function actualizarResumenPrestamos(cantidad) {
  const contadorResumen = document.getElementById("contador-resumen");

  if (contadorResumen) {
    contadorResumen.textContent = cantidad;
  }
}

async function cancelarPrestamo(prestamoId, boton) {
  const confirmar = window.confirm(
    "¿Estás seguro de que querés cancelar este préstamo?",
  );

  if (!confirmar) return;

  const token = obtenerToken();

  if (!token) {
    window.location.href = "login.html";
    return;
  }

  boton.disabled = true;
  boton.textContent = "Cancelando...";

  try {
    const respuesta = await fetch(
      `/api/prestamos/${encodeURIComponent(prestamoId)}/cancelar`,
      {
        method: "PATCH",
        headers: {
          Authorization: `Bearer ${token}`,
        },
      },
    );

    const datos = await respuesta.json();

    if (respuesta.status === 401) {
      cerrarSesion();
      throw new Error("Tu sesión expiró. Iniciá sesión nuevamente.");
    }

    if (!respuesta.ok) {
      throw new Error(datos.error || "No se pudo cancelar el préstamo.");
    }

    await cargarMisPrestamos();
  } catch (error) {
    console.error("Error al cancelar el préstamo:", error);

    window.alert(error.message || "Ocurrió un error al cancelar el préstamo.");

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
    headers: {
      Authorization: `Bearer ${token}`,
    },
  });

  const datos = await respuesta.json();

  if (respuesta.status === 401) {
    cerrarSesion();

    throw new Error("Tu sesión expiró. Iniciá sesión nuevamente.");
  }

  if (!respuesta.ok) {
    throw new Error(datos.error || "No se pudieron consultar tus préstamos.");
  }

  if (!Array.isArray(datos.prestamos)) {
    throw new Error("La respuesta de préstamos no es válida.");
  }

  renderizarPrestamos(datos.prestamos);

  actualizarResumenPrestamos(datos.total);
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
    await cargarMisPrestamos();
  } catch (error) {
    console.error("No se pudieron cargar los préstamos:", error);

    const mensaje = crearElementoPrestamo(
      "p",
      "estado-error",
      error.message || "Ocurrió un error al cargar tus préstamos.",
    );

    contenedorPrestamos.replaceChildren(mensaje);

    actualizarResumenPrestamos(0);
  }
}

iniciarPrestamos();
