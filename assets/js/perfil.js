const formularioPerfil = document.getElementById("formulario-perfil");
const mensajePerfil = document.getElementById("mensaje-perfil");
const botonGuardarPerfil = document.getElementById("boton-guardar-perfil");
const botonRestablecerPerfil = document.getElementById("boton-restablecer-perfil");

let perfilActual = null;

function mostrarMensajePerfil(mensaje, tipo = "") {
  mensajePerfil.textContent = mensaje;
  mensajePerfil.className = "perfil-mensaje";
  if (tipo) mensajePerfil.classList.add(`perfil-mensaje-${tipo}`);
}

function formatearFechaAlta(valor) {
  if (!valor) return "No disponible";
  const fecha = new Date(valor);
  if (Number.isNaN(fecha.getTime())) return "No disponible";
  return new Intl.DateTimeFormat("es-AR", {
    day: "2-digit",
    month: "long",
    year: "numeric",
  }).format(fecha);
}

function completarFormulario(usuario) {
  document.getElementById("perfil-nombre").value = usuario.nombre || "";
  document.getElementById("perfil-apellido").value = usuario.apellido || "";
  document.getElementById("perfil-email").value = usuario.email || "";
  document.getElementById("perfil-rol").value = usuario.role === "ADMIN" ? "Administrador" : "Lector";
  document.getElementById("perfil-alta").value = formatearFechaAlta(usuario.createdAt);
  document.getElementById("perfil-avatar").textContent = (usuario.nombre || "P").trim().charAt(0).toLocaleUpperCase("es");
  const saludoNavegacion = document.querySelector(".auth-dropdown-saludo");
  if (saludoNavegacion) saludoNavegacion.textContent = `Hola, ${usuario.nombre}`;
}

async function cargarPerfil() {
  const token = obtenerToken();
  if (!token) {
    window.location.replace("login.html");
    return;
  }

  botonGuardarPerfil.disabled = true;
  try {
    const respuesta = await fetch("/api/auth/perfil", {
      headers: { Authorization: `Bearer ${token}` },
    });
    const datos = await respuesta.json().catch(() => ({}));

    if (respuesta.status === 401 || respuesta.status === 403) {
      cerrarSesion();
      window.location.replace("login.html");
      return;
    }
    if (!respuesta.ok || !datos.usuario) {
      throw new Error(datos.error || "No se pudieron cargar tus datos.");
    }

    perfilActual = datos.usuario;
    guardarSesion(token, perfilActual);
    completarFormulario(perfilActual);
  } catch (error) {
    mostrarMensajePerfil(error.message, "error");
    formularioPerfil.querySelectorAll("input").forEach((input) => { input.disabled = true; });
  } finally {
    botonGuardarPerfil.disabled = !perfilActual;
    botonRestablecerPerfil.disabled = !perfilActual;
  }
}

formularioPerfil.addEventListener("submit", async (evento) => {
  evento.preventDefault();
  mostrarMensajePerfil("");

  const nombre = document.getElementById("perfil-nombre").value.trim();
  const apellido = document.getElementById("perfil-apellido").value.trim();

  if (!nombre || !apellido) {
    mostrarMensajePerfil("El nombre y el apellido son obligatorios.", "error");
    return;
  }
  if (nombre.length > 80 || apellido.length > 80) {
    mostrarMensajePerfil("El nombre y el apellido no pueden superar los 80 caracteres.", "error");
    return;
  }
  if (nombre === perfilActual?.nombre && apellido === perfilActual?.apellido) {
    mostrarMensajePerfil("No hay cambios para guardar.");
    return;
  }

  botonGuardarPerfil.disabled = true;
  botonRestablecerPerfil.disabled = true;
  botonGuardarPerfil.textContent = "Guardando...";
  try {
    const respuesta = await fetch("/api/auth/perfil", {
      method: "PATCH",
      headers: {
        "Content-Type": "application/json",
        Authorization: `Bearer ${obtenerToken()}`,
      },
      body: JSON.stringify({ nombre, apellido }),
    });
    const datos = await respuesta.json().catch(() => ({}));

    if (respuesta.status === 401 || respuesta.status === 403) {
      cerrarSesion();
      window.location.replace("login.html");
      return;
    }
    if (!respuesta.ok || !datos.usuario) {
      throw new Error(datos.error || "No se pudieron guardar los cambios.");
    }

    perfilActual = datos.usuario;
    guardarSesion(obtenerToken(), perfilActual);
    completarFormulario(perfilActual);
    mostrarMensajePerfil(datos.mensaje || "Tu perfil se actualizó correctamente.", "exito");
  } catch (error) {
    mostrarMensajePerfil(error.message, "error");
  } finally {
    botonGuardarPerfil.disabled = false;
    botonRestablecerPerfil.disabled = false;
    botonGuardarPerfil.textContent = "Guardar cambios";
  }
});

botonRestablecerPerfil.addEventListener("click", () => {
  if (perfilActual) completarFormulario(perfilActual);
  mostrarMensajePerfil("Se descartaron los cambios pendientes.");
});

cargarPerfil();
