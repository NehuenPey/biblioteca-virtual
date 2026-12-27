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

async function actualizarNavegacionAuth() {
  const usuario = await obtenerPerfil();
  const contenedor = document.getElementById("auth-nav");

  if (!contenedor) return;

  contenedor.replaceChildren();

  if (usuario) {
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
      enlaceAdmin.textContent = "Administración";
      panel.appendChild(enlaceAdmin);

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
