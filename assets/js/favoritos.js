const contenedorFavoritos = document.getElementById("contenedor-favoritos");
const estadoFavoritos = document.getElementById("estado-favoritos");
const cantidadFavoritos = document.getElementById("cantidad-favoritos");

function actualizarEstadoFavoritos(mensaje, tipo = "info") {
  estadoFavoritos.textContent = mensaje;
  estadoFavoritos.className = "estado-favoritos";
  if (tipo !== "info") estadoFavoritos.classList.add(`estado-favoritos-${tipo}`);
  estadoFavoritos.hidden = !mensaje;
}

function crearTarjetaFavorito(libro) {
  const tarjeta = document.createElement("article");
  tarjeta.className = "tarjeta-libro tarjeta-favorito";

  const enlace = document.createElement("a");
  enlace.className = "tarjeta-enlace";
  enlace.href = `libro.html?id=${encodeURIComponent(libro.id)}`;

  const portada = document.createElement("div");
  portada.className = "portada-libro";

  const imagen = document.createElement("img");
  if (typeof libro.portada === "string" &&
      (libro.portada.startsWith("/assets/img/") || libro.portada.startsWith("https://"))) {
    imagen.src = libro.portada;
  }
  imagen.alt = `Portada de ${libro.titulo || "libro"}`;
  imagen.loading = "lazy";
  imagen.decoding = "async";
  imagen.addEventListener("error", () => {
    imagen.remove();
    const fallback = document.createElement("span");
    fallback.className = "portada-sin-imagen";
    fallback.textContent = "Portada no disponible";
    portada.appendChild(fallback);
  }, { once: true });
  portada.appendChild(imagen);

  const informacion = document.createElement("div");
  informacion.className = "informacion-libro";

  const titulo = document.createElement("h2");
  titulo.textContent = libro.titulo || "Título no disponible";

  const autor = document.createElement("p");
  autor.className = "autor";
  autor.textContent = libro.autor || "Autor no disponible";

  const genero = document.createElement("p");
  genero.className = "genero";
  genero.textContent = libro.genero || "";

  informacion.append(titulo, autor, genero);
  enlace.append(portada, informacion);

  const boton = document.createElement("button");
  boton.type = "button";
  boton.className = "boton-favorito";
  boton.textContent = "Quitar de favoritos";
  boton.setAttribute("aria-label", `Quitar ${libro.titulo || "libro"} de favoritos`);
  boton.addEventListener("click", () => quitarFavorito(libro.id, tarjeta, boton));

  tarjeta.append(enlace, boton);
  return tarjeta;
}

async function quitarFavorito(bookId, tarjeta, boton) {
  const token = obtenerToken();
  if (!token) {
    actualizarEstadoFavoritos("Tu sesión expiró. Iniciá sesión nuevamente.", "error");
    return;
  }

  boton.disabled = true;
  boton.textContent = "Quitando...";

  try {
    const respuesta = await fetch(`/api/favoritos/${encodeURIComponent(bookId)}`, {
      method: "DELETE",
      headers: { Authorization: `Bearer ${token}` },
    });
    const datos = await respuesta.json().catch(() => ({}));

    if (respuesta.status === 401 || respuesta.status === 403) {
      cerrarSesion();
      throw new Error("Tu sesión expiró. Iniciá sesión nuevamente.");
    }
    if (!respuesta.ok) {
      throw new Error(datos.error || "No se pudo quitar el libro de favoritos.");
    }

    tarjeta.remove();
    const total = contenedorFavoritos.querySelectorAll(".tarjeta-favorito").length;
    cantidadFavoritos.textContent = String(total);
    if (total === 0) {
      actualizarEstadoFavoritos("Todavía no guardaste libros en favoritos.");
    }
    mostrarNotificacionGlobal("Libro eliminado de tus favoritos.");
  } catch (error) {
    console.error("Error al quitar favorito:", error);
    boton.disabled = false;
    boton.textContent = "Quitar de favoritos";
    actualizarEstadoFavoritos(error.message, "error");
  }
}

async function iniciarPaginaFavoritos() {
  const usuario = await obtenerPerfil();

  if (usuario?.role !== "READER") {
    cantidadFavoritos.textContent = "0";
    contenedorFavoritos.replaceChildren();

    if (usuario?.role === "ADMIN") {
      actualizarEstadoFavoritos("La sección de favoritos está disponible para cuentas lectoras.", "error");
    } else {
      actualizarEstadoFavoritos("Iniciá sesión con una cuenta lectora para consultar tus favoritos.", "error");
    }
    return;
  }

  try {
    const respuesta = await fetch("/api/favoritos", {
      headers: { Authorization: `Bearer ${obtenerToken()}` },
    });
    const datos = await respuesta.json().catch(() => ({}));

    if (respuesta.status === 401 || respuesta.status === 403) {
      cerrarSesion();
      throw new Error("Tu sesión expiró. Iniciá sesión nuevamente.");
    }
    if (!respuesta.ok) {
      throw new Error(datos.error || "No se pudieron cargar tus favoritos.");
    }
    if (!Array.isArray(datos.favoritos)) {
      throw new Error("La respuesta de favoritos no es válida.");
    }

    const fragmento = document.createDocumentFragment();
    datos.favoritos.forEach((favorito) => {
      if (favorito.book) fragmento.appendChild(crearTarjetaFavorito(favorito.book));
    });

    contenedorFavoritos.replaceChildren(fragmento);
    const total = contenedorFavoritos.querySelectorAll(".tarjeta-favorito").length;
    cantidadFavoritos.textContent = String(total);

    if (total === 0) {
      actualizarEstadoFavoritos("Todavía no guardaste libros en favoritos.");
    } else {
      actualizarEstadoFavoritos("");
    }
  } catch (error) {
    console.error("Error al cargar favoritos:", error);
    cantidadFavoritos.textContent = "—";
    actualizarEstadoFavoritos(error.message || "No se pudieron cargar tus favoritos.", "error");
  }
}

iniciarPaginaFavoritos();