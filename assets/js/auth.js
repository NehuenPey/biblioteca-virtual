const CLAVE_TOKEN = "papiroToken";
const CLAVE_USUARIO = "papiroUsuario";

function guardarSesion(token, usuario) {
  sessionStorage.setItem(CLAVE_TOKEN, token);
  sessionStorage.setItem(CLAVE_USUARIO, JSON.stringify(usuario));
}

function obtenerToken() {
  return sessionStorage.getItem(CLAVE_TOKEN);
}

function obtenerUsuario() {
  try {
    const usuario = sessionStorage.getItem(CLAVE_USUARIO);
    return usuario ? JSON.parse(usuario) : null;
  } catch (error) {
    cerrarSesion();
    return null;
  }
}

function cerrarSesion() {
  sessionStorage.removeItem(CLAVE_TOKEN);
  sessionStorage.removeItem(CLAVE_USUARIO);
}

async function obtenerPerfil() {
  const token = obtenerToken();

  if (!token) return null;

  try {
    const respuesta = await fetch("/api/auth/perfil", {
      headers: {
        Authorization: `Bearer ${token}`,
      },
    });

    if (respuesta.status === 401 || respuesta.status === 403) {
      cerrarSesion();
      return null;
    }

    if (!respuesta.ok) {
      throw new Error(`La API de autenticación respondió con estado ${respuesta.status}.`);
    }

    const datos = await respuesta.json();

    sessionStorage.setItem(CLAVE_USUARIO, JSON.stringify(datos.usuario));

    return datos.usuario;
  } catch (error) {
    console.error("No se pudo verificar la sesión:", error);
    return null;
  }
}

function mostrarMensajeAuth(mensaje, tipo = "") {
  const elemento = document.getElementById("mensaje-auth");

  if (!elemento) return;

  elemento.textContent = mensaje;
  elemento.className = "auth-mensaje";

  if (tipo === "error") {
    elemento.classList.add("auth-mensaje-error");
  }

  if (tipo === "exito") {
    elemento.classList.add("auth-mensaje-exito");
  }
}

function configurarFormularioLogin() {
  const formulario = document.getElementById("formulario-login");

  if (!formulario) return;

  formulario.addEventListener("submit", async (evento) => {
    evento.preventDefault();
    mostrarMensajeAuth("");

    if (!formulario.reportValidity()) return;

    const email = document.getElementById("email").value.trim();
    const password = document.getElementById("password").value;

    const boton = document.getElementById("boton-login");
    boton.disabled = true;
    boton.textContent = "Ingresando...";

    try {
      const respuesta = await fetch("/api/auth/login", {
        method: "POST",
        headers: {
          "Content-Type": "application/json",
        },
        body: JSON.stringify({ email, password }),
      });

      const datos = await respuesta.json();

      if (!respuesta.ok) {
        mostrarMensajeAuth(
          datos.error || "No se pudo iniciar sesión.",
          "error",
        );
        return;
      }

      guardarSesion(datos.token, datos.usuario);

      mostrarMensajeAuth("Sesión iniciada correctamente.", "exito");

      window.location.href = "index.html";
    } catch (error) {
      console.error("Error en el inicio de sesión:", error);
      mostrarMensajeAuth(
        "No se pudo conectar con el servidor. Intentá nuevamente.",
        "error",
      );
    } finally {
      boton.disabled = false;
      boton.textContent = "Iniciar sesión";
    }
  });
}

function configurarFormularioRegistro() {
  const formulario = document.getElementById("formulario-registro");

  if (!formulario) return;

  formulario.addEventListener("submit", async (evento) => {
    evento.preventDefault();
    mostrarMensajeAuth("");

    if (!formulario.reportValidity()) return;

    const nombre = document.getElementById("nombre").value.trim();
    const apellido = document.getElementById("apellido").value.trim();
    const email = document.getElementById("email").value.trim();
    const password = document.getElementById("password").value;

    if (!nombre || !apellido || !email || !password) {
      mostrarMensajeAuth("Todos los campos son obligatorios.", "error");
      return;
    }

    if (password.length < 8) {
      mostrarMensajeAuth(
        "La contraseña debe tener al menos 8 caracteres.",
        "error",
      );
      return;
    }

    const boton = document.getElementById("boton-registro");
    boton.disabled = true;
    boton.textContent = "Creando cuenta...";

    try {
      const respuesta = await fetch("/api/auth/registro", {
        method: "POST",
        headers: {
          "Content-Type": "application/json",
        },
        body: JSON.stringify({
          nombre,
          apellido,
          email,
          password,
        }),
      });

      const datos = await respuesta.json();

      if (!respuesta.ok) {
        mostrarMensajeAuth(
          datos.error || "No se pudo crear la cuenta.",
          "error",
        );
        return;
      }

      formulario.reset();

      mostrarMensajeAuth("¡Cuenta creada! Ya podés iniciar sesión.", "exito");

      setTimeout(() => {
        window.location.href = "login.html";
      }, 3000);
    } catch (error) {
      console.error("Error en el registro:", error);
      mostrarMensajeAuth(
        "No se pudo conectar con el servidor. Intentá nuevamente.",
        "error",
      );
    } finally {
      boton.disabled = false;
      boton.textContent = "Crear cuenta";
    }
  });
}
function contarLibrosUnicos(prestamos) {
  const libros = new Set();

  prestamos.forEach((prestamo) => {
    const libroId =
      prestamo.bookCopy?.book?.id ||
      prestamo.bookId ||
      prestamo.bookCopyId ||
      prestamo.id;

    if (libroId) libros.add(libroId);
  });

  return libros.size;
}

function mostrarNotificacionGlobal(mensaje, tipo = "exito") {
  const anterior = document.getElementById("notificacion-global");
  if (anterior) anterior.remove();

  const notificacion = document.createElement("div");
  notificacion.id = "notificacion-global";
  notificacion.setAttribute("role", "status");
  notificacion.setAttribute("aria-live", "polite");
  notificacion.textContent = mensaje;

  Object.assign(notificacion.style, {
    position: "fixed",
    right: "24px",
    bottom: "24px",
    zIndex: "9999",
    maxWidth: "min(420px, calc(100vw - 32px))",
    padding: "14px 18px",
    borderRadius: "14px",
    color: "#fff",
    background: tipo === "error" ? "#9f3f4b" : "#26344a",
    boxShadow: "0 12px 32px rgba(20, 30, 45, .22)",
    fontSize: "14px",
    fontWeight: "600",
    lineHeight: "1.5",
  });

  document.body.appendChild(notificacion);
  window.setTimeout(() => notificacion.remove(), 4500);
}

async function actualizarContadorPrestamos(usuario) {
  const contador = document.getElementById("contador-prestamos");
  const enlaceContador = contador?.closest(".contador");
  const enlaceMenuPrestamos = document.querySelector('.menu a[href="prestamos.html"]');

  if (usuario?.role === "ADMIN") {
    enlaceContador?.remove();
    enlaceMenuPrestamos?.closest("li")?.remove();
    return;
  }

  if (!contador || usuario?.role !== "READER") {
    if (enlaceContador) enlaceContador.hidden = true;
    return;
  }

  enlaceContador.hidden = false;
  contador.textContent = "…";

  const token = obtenerToken();
  if (!token) {
    contador.textContent = "0";
    return;
  }

  try {
    const respuesta = await fetch("/api/prestamos/mis-prestamos", {
      headers: { Authorization: `Bearer ${token}` },
    });

    if (respuesta.status === 401 || respuesta.status === 403) {
      cerrarSesion();
      contador.textContent = "0";
      return;
    }

    if (!respuesta.ok) {
      throw new Error(`La API respondió con estado ${respuesta.status}.`);
    }

    const datos = await respuesta.json();

    if (!Array.isArray(datos.prestamos)) {
      throw new Error("La respuesta de préstamos no es válida.");
    }

    contador.textContent = String(contarLibrosUnicos(datos.prestamos));
  } catch (error) {
    console.error("No se pudo actualizar el contador de préstamos:", error);
    contador.textContent = "—";
  }
}


function crearCentroNotificaciones(usuario) {
  const token = obtenerToken();
  if (!token || !usuario) return null;

  const contenedor = document.createElement("div");
  contenedor.className = "notificaciones-contenedor";

  const boton = document.createElement("button");
  boton.type = "button";
  boton.className = "notificaciones-campana";
  boton.setAttribute("aria-label", "Abrir notificaciones");
  boton.setAttribute("aria-expanded", "false");
  boton.innerHTML = '<svg viewBox="0 0 24 24" aria-hidden="true"><path d="M18 8a6 6 0 0 0-12 0c0 7-3 7-3 9h18c0-2-3-2-3-9"></path><path d="M10 21h4"></path></svg><span class="notificaciones-contador" hidden></span>';

  const panel = document.createElement("section");
  panel.className = "notificaciones-panel";
  panel.hidden = true;
  panel.setAttribute("aria-label", "Centro de notificaciones");
  panel.setAttribute("role", "region");

  const encabezado = document.createElement("div");
  encabezado.className = "notificaciones-encabezado";
  const titulo = document.createElement("strong");
  titulo.textContent = "Notificaciones";
  const marcarTodas = document.createElement("button");
  marcarTodas.type = "button";
  marcarTodas.className = "notificaciones-marcar-todas";
  marcarTodas.textContent = "Marcar todas como leídas";
  encabezado.append(titulo, marcarTodas);

  const lista = document.createElement("div");
  lista.className = "notificaciones-lista";
  lista.setAttribute("aria-live", "polite");
  panel.append(encabezado, lista);
  contenedor.append(boton, panel);

  let pagina = 1;
  let totalPaginas = 1;
  let cargando = false;
  let noLeidas = 0;

  function actualizarContador(cantidad) {
    noLeidas = Number(cantidad) || 0;
    const badge = boton.querySelector(".notificaciones-contador");
    badge.hidden = noLeidas <= 0;
    badge.textContent = noLeidas > 99 ? "99+" : String(noLeidas);
    boton.setAttribute("aria-label", noLeidas
      ? `Notificaciones, ${noLeidas} sin leer`
      : "Notificaciones");
  }

  function fechaNotificacion(valor) {
    if (!valor) return "";
    const fecha = new Date(valor);
    if (Number.isNaN(fecha.getTime())) return "";
    return new Intl.DateTimeFormat("es-AR", {
      dateStyle: "short",
      timeStyle: "short",
    }).format(fecha);
  }

  function crearElementoNotificacion(notificacion) {
    const item = document.createElement("button");
    item.type = "button";
    item.className = "notificaciones-item";
    if (!notificacion.readAt) item.classList.add("no-leida");

    const contenido = document.createElement("span");
    contenido.className = "notificaciones-item-contenido";
    const tituloItem = document.createElement("strong");
    tituloItem.textContent = notificacion.titulo || "Notificación";
    const mensaje = document.createElement("span");
    mensaje.textContent = notificacion.mensaje || "";
    const fecha = document.createElement("small");
    fecha.textContent = fechaNotificacion(notificacion.createdAt);
    contenido.append(tituloItem, mensaje, fecha);
    item.appendChild(contenido);

    if (!notificacion.readAt) {
      const punto = document.createElement("span");
      punto.className = "notificaciones-punto";
      punto.setAttribute("aria-label", "No leída");
      item.appendChild(punto);
    }

    item.addEventListener("click", async () => {
      const destino = notificacion.type === "NEW_REVIEW" &&
        notificacion.entidadTipo === "BOOK" && notificacion.entidadId
        ? `libro.html?id=${encodeURIComponent(notificacion.entidadId)}#resenas`
        : null;

      if (!notificacion.readAt) {
        item.disabled = true;
        try {
          const respuesta = await fetch(`/api/notificaciones/${encodeURIComponent(notificacion.id)}/leer`, {
            method: "PATCH",
            headers: { Authorization: `Bearer ${token}` },
          });
          const datos = await respuesta.json().catch(() => ({}));
          if (respuesta.status === 401) {
            cerrarSesion();
            window.location.replace("login.html");
            return;
          }
          if (!respuesta.ok) throw new Error(datos.error || "No se pudo marcar como leída.");
          notificacion.readAt = datos.notificacion?.readAt || new Date().toISOString();
          item.classList.remove("no-leida");
          item.querySelector(".notificaciones-punto")?.remove();
          actualizarContador(Math.max(0, noLeidas - 1));
        } catch (error) {
          console.error("No se pudo marcar la notificación como leída:", error);
          mostrarNotificacionGlobal(error.message, "error");
          item.disabled = false;
          return;
        }
        item.disabled = false;
      }

      if (destino) window.location.href = destino;
    });
    return item;
  }

  async function cargarNotificaciones() {
    if (cargando) return;
    cargando = true;
    lista.replaceChildren();
    const cargandoTexto = document.createElement("p");
    cargandoTexto.className = "notificaciones-estado";
    cargandoTexto.textContent = "Cargando notificaciones…";
    lista.appendChild(cargandoTexto);

    try {
      const respuesta = await fetch(`/api/notificaciones?pagina=${pagina}&limite=10`, {
        headers: { Authorization: `Bearer ${token}` },
      });
      const datos = await respuesta.json().catch(() => ({}));
      if (respuesta.status === 401) {
        cerrarSesion();
        window.location.replace("login.html");
        return;
      }
      if (!respuesta.ok) throw new Error(datos.error || "No se pudieron cargar las notificaciones.");
      if (!Array.isArray(datos.notificaciones)) throw new Error("La respuesta de notificaciones no es válida.");

      lista.replaceChildren();
      actualizarContador(datos.noLeidas);
      totalPaginas = datos.paginacion?.totalPaginas || 1;

      if (!Array.isArray(datos.notificaciones) || datos.notificaciones.length === 0) {
        const vacio = document.createElement("p");
        vacio.className = "notificaciones-estado";
        vacio.textContent = "No tenés notificaciones por ahora.";
        lista.appendChild(vacio);
      } else {
        datos.notificaciones.forEach((notificacion) => {
          lista.appendChild(crearElementoNotificacion(notificacion));
        });
      }

      if (totalPaginas > 1) {
        const paginacion = document.createElement("div");
        paginacion.className = "notificaciones-paginacion";
        const anterior = document.createElement("button");
        anterior.type = "button";
        anterior.textContent = "Anterior";
        anterior.disabled = pagina <= 1;
        anterior.addEventListener("click", () => { pagina -= 1; cargarNotificaciones(); });
        const siguiente = document.createElement("button");
        siguiente.type = "button";
        siguiente.textContent = "Siguiente";
        siguiente.disabled = pagina >= totalPaginas;
        siguiente.addEventListener("click", () => { pagina += 1; cargarNotificaciones(); });
        const indicador = document.createElement("span");
        indicador.textContent = `${pagina} / ${totalPaginas}`;
        paginacion.append(anterior, indicador, siguiente);
        lista.appendChild(paginacion);
      }
    } catch (error) {
      lista.replaceChildren();
      const estado = document.createElement("p");
      estado.className = "notificaciones-estado notificaciones-error";
      estado.textContent = error.message;
      lista.appendChild(estado);
      console.error("Error al cargar notificaciones:", error);
    } finally {
      cargando = false;
    }
  }

  marcarTodas.addEventListener("click", async () => {
    if (noLeidas === 0) return;
    marcarTodas.disabled = true;
    try {
      const respuesta = await fetch("/api/notificaciones/leer-todas", {
        method: "PATCH",
        headers: { Authorization: `Bearer ${token}` },
      });
      const datos = await respuesta.json().catch(() => ({}));
      if (respuesta.status === 401) {
        cerrarSesion();
        window.location.replace("login.html");
        return;
      }
      if (!respuesta.ok) throw new Error(datos.error || "No se pudieron marcar las notificaciones.");
      await cargarNotificaciones();
      mostrarNotificacionGlobal(datos.mensaje || "Notificaciones actualizadas.");
    } catch (error) {
      mostrarNotificacionGlobal(error.message, "error");
    } finally {
      marcarTodas.disabled = false;
    }
  });

  boton.addEventListener("click", async () => {
    const abierto = boton.getAttribute("aria-expanded") === "true";
    boton.setAttribute("aria-expanded", String(!abierto));
    panel.hidden = abierto;
    if (!abierto) {
      pagina = 1;
      await cargarNotificaciones();
    }
  });

  document.addEventListener("click", (evento) => {
    if (!contenedor.contains(evento.target)) {
      boton.setAttribute("aria-expanded", "false");
      panel.hidden = true;
    }
  });
  document.addEventListener("keydown", (evento) => {
    if (evento.key === "Escape" && !panel.hidden) {
      boton.setAttribute("aria-expanded", "false");
      panel.hidden = true;
      boton.focus();
    }
  });

  async function actualizarSoloContador() {
    try {
      const respuesta = await fetch("/api/notificaciones/no-leidas", {
        headers: { Authorization: `Bearer ${token}` },
      });
      if (respuesta.status === 401) {
        cerrarSesion();
        window.location.replace("login.html");
        return;
      }
      if (!respuesta.ok) return;
      const datos = await respuesta.json().catch(() => ({}));
      actualizarContador(datos.noLeidas);
    } catch (error) {
      console.error("No se pudo actualizar el contador de notificaciones:", error);
    }
  }

  actualizarSoloContador();
  window.setInterval(actualizarSoloContador, 60000);
  return contenedor;
}

async function actualizarNavegacionAuth() {
  const usuario = await obtenerPerfil();
  const contenedor = document.getElementById("auth-nav");

  if (!contenedor) return;

  contenedor.replaceChildren();

  if (usuario) {
    const centroNotificaciones = crearCentroNotificaciones(usuario);
    if (centroNotificaciones && contenedor.parentElement) {
      contenedor.parentElement.insertBefore(centroNotificaciones, contenedor);
    }
    const desplegable = document.createElement("div");
    desplegable.className = "auth-dropdown";

    const boton = document.createElement("button");
    boton.type = "button";
    boton.className = "auth-dropdown-toggle";
    boton.setAttribute("aria-haspopup", "true");
    boton.setAttribute("aria-expanded", "false");
    boton.innerHTML = `<span class="auth-dropdown-saludo"></span><span class="auth-dropdown-flecha" aria-hidden="true">⌄</span>`;
    boton.querySelector(".auth-dropdown-saludo").textContent = `Hola, ${usuario.nombre}`;

    const panel = document.createElement("div");
    panel.className = "auth-dropdown-panel";
    panel.hidden = true;

    const enlacePerfil = document.createElement("a");
    enlacePerfil.href = "perfil.html";
    enlacePerfil.textContent = "Mi perfil";
    if (window.location.pathname.endsWith("/perfil.html")) {
      enlacePerfil.classList.add("activo");
    }
    panel.appendChild(enlacePerfil);

    if (usuario.role === "READER") {
      const enlacePrestamos = document.createElement("a");
      enlacePrestamos.href = "prestamos.html";
      enlacePrestamos.textContent = "Mis préstamos";
      if (window.location.pathname.endsWith("/prestamos.html")) {
        enlacePrestamos.classList.add("activo");
      }

      const enlaceFavoritos = document.createElement("a");
      enlaceFavoritos.href = "favoritos.html";
      enlaceFavoritos.textContent = "Mis favoritos";
      if (window.location.pathname.endsWith("/favoritos.html")) {
        enlaceFavoritos.classList.add("activo");
      }

      panel.append(enlacePrestamos, enlaceFavoritos);
    }

    if (usuario.role === "ADMIN") {
      const enlaceAdmin = document.createElement("a");
      enlaceAdmin.href = "admin-prestamos.html";
      enlaceAdmin.textContent = "Préstamos";
      if (window.location.pathname.endsWith("/admin-prestamos.html")) {
        enlaceAdmin.classList.add("activo");
      }
      panel.appendChild(enlaceAdmin);

      const enlaceInventario = document.createElement("a");
      enlaceInventario.href = "admin-inventario.html";
      enlaceInventario.textContent = "Gestión de inventario";
      if (window.location.pathname.endsWith("/admin-inventario.html")) {
        enlaceInventario.classList.add("activo");
      }
      panel.appendChild(enlaceInventario);

      const enlaceEstadisticas = document.createElement("a");
      enlaceEstadisticas.href = "admin-estadisticas.html";
      enlaceEstadisticas.textContent = "Estadísticas";
      if (window.location.pathname.endsWith("/admin-estadisticas.html")) {
        enlaceEstadisticas.classList.add("activo");
      }
      panel.appendChild(enlaceEstadisticas);
    }

    const separador = document.createElement("div");
    separador.className = "auth-dropdown-separador";
    separador.setAttribute("aria-hidden", "true");

    const botonCerrarSesion = document.createElement("button");
    botonCerrarSesion.type = "button";
    botonCerrarSesion.className = "auth-dropdown-cerrar";
    botonCerrarSesion.textContent = "Cerrar sesión";
    botonCerrarSesion.addEventListener("click", () => {
      const confirmar = window.confirm(
        "¿Estás seguro de que querés cerrar tu sesión?",
      );
      if (!confirmar) return;

      cerrarSesion();
      sessionStorage.setItem(
        "papiroMensajeFlash",
        "Sesión cerrada correctamente.",
      );
      window.location.replace("index.html");
    });

    panel.append(separador, botonCerrarSesion);
    boton.addEventListener("click", () => {
      const abierto = boton.getAttribute("aria-expanded") === "true";
      boton.setAttribute("aria-expanded", String(!abierto));
      panel.hidden = abierto;
    });

    document.addEventListener("click", (evento) => {
      if (!desplegable.contains(evento.target)) {
        boton.setAttribute("aria-expanded", "false");
        panel.hidden = true;
      }
    });

    document.addEventListener("keydown", (evento) => {
      if (evento.key === "Escape") {
        boton.setAttribute("aria-expanded", "false");
        panel.hidden = true;
        boton.focus();
      }
    });

    desplegable.append(boton, panel);
    contenedor.appendChild(desplegable);
    return;
  }

  const enlaceLogin = document.createElement("a");
  enlaceLogin.href = "login.html";
  enlaceLogin.textContent = "Ingresar";
  enlaceLogin.className = "auth-nav-ingresar";
  contenedor.appendChild(enlaceLogin);
}

function mostrarMensajeFlash() {
  const mensaje = sessionStorage.getItem("papiroMensajeFlash");

  if (!mensaje) return;

  sessionStorage.removeItem("papiroMensajeFlash");
  mostrarNotificacionGlobal(mensaje);
}

configurarFormularioLogin();
configurarFormularioRegistro();
actualizarNavegacionAuth();
mostrarMensajeFlash();
