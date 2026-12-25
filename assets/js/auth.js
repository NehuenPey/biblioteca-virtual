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
async function actualizarContadorPrestamos(usuario) {
  const contador = document.getElementById("contador-prestamos");

  if (!contador) return;

  contador.textContent = "0";

  if (!usuario || usuario.role !== "READER") return;

  const token = obtenerToken();

  if (!token) return;

  try {
    const respuesta = await fetch("/api/prestamos/mis-prestamos", {
      headers: {
        Authorization: `Bearer ${token}`,
      },
    });

    if (respuesta.status === 401) {
      cerrarSesion();
      return;
    }

    if (!respuesta.ok) return;

    const datos = await respuesta.json();

    if (!Array.isArray(datos.prestamos)) {
      throw new Error("La respuesta de préstamos no es válida.");
    }

    const estadosVigentes = ["PENDING", "APPROVED", "ACTIVE", "OVERDUE"];
    const cantidad = datos.prestamos.filter((prestamo) =>
      estadosVigentes.includes(prestamo.estado),
    ).length;

    contador.textContent = String(cantidad);
  } catch (error) {
    console.error("No se pudo actualizar el contador de préstamos:", error);
  }
}

async function actualizarNavegacionAuth() {
  const usuario = await obtenerPerfil();

  await actualizarContadorPrestamos(usuario);

  const contenedor = document.getElementById("auth-nav");

  if (!contenedor) return;

  contenedor.replaceChildren();

  if (usuario) {
    const saludo = document.createElement("span");
    saludo.textContent = `Hola, ${usuario.nombre}`;

    const botonCerrarSesion = document.createElement("button");
    botonCerrarSesion.type = "button";
    botonCerrarSesion.textContent = "Cerrar sesión";
    botonCerrarSesion.className = "auth-nav-boton";

    botonCerrarSesion.addEventListener("click", () => {
      cerrarSesion();
      actualizarNavegacionAuth();
    });

    if (usuario.role === "ADMIN") {
      const enlaceAdmin = document.createElement("a");
      enlaceAdmin.href = "admin-prestamos.html";
      enlaceAdmin.textContent = "Administración";
      enlaceAdmin.className = "auth-nav-admin";
      contenedor.appendChild(enlaceAdmin);
    }

    contenedor.append(saludo, botonCerrarSesion);
    return;
  }

  const enlaceLogin = document.createElement("a");

  enlaceLogin.href = "login.html";
  enlaceLogin.textContent = "Ingresar";
  enlaceLogin.className = "auth-nav-ingresar";

  contenedor.appendChild(enlaceLogin);
}

configurarFormularioLogin();
configurarFormularioRegistro();
actualizarNavegacionAuth();
