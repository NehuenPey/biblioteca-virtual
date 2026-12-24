
const CLAVE_RESERVAS = "bibliotecaReservas";

function obtenerReservas() {
  try {
    const reservasGuardadas = localStorage.getItem(CLAVE_RESERVAS);

    if (!reservasGuardadas) {
      return [];
    }

    const reservas = JSON.parse(reservasGuardadas);

    if (!Array.isArray(reservas)) {
      localStorage.removeItem(CLAVE_RESERVAS);
      return [];
    }

    return [
      ...new Set(
        reservas.filter(
          (id) => typeof id === "string" && id.trim() !== ""
        )
      ),
    ];
  } catch (error) {
    console.warn(
      "Las reservas guardadas estaban dañadas. Se restablecerá el almacenamiento."
    );

    try {
      localStorage.removeItem(CLAVE_RESERVAS);
    } catch (errorAlmacenamiento) {
      console.error(
        "No se pudieron limpiar las reservas:",
        errorAlmacenamiento
      );
    }

    return [];
  }
}

function guardarReservas(reservas) {
  try {
    localStorage.setItem(
      CLAVE_RESERVAS,
      JSON.stringify(reservas)
    );

    return true;
  } catch (error) {
    console.error("No se pudieron guardar las reservas:", error);
    return false;
  }
}

function estaReservado(idLibro) {
  return obtenerReservas().includes(idLibro);
}

function reservarLibro(idLibro) {
  if (typeof idLibro !== "string" || idLibro.trim() === "") {
    return false;
  }

  const reservas = obtenerReservas();

  if (reservas.includes(idLibro)) {
    return false;
  }

  reservas.push(idLibro);

  return guardarReservas(reservas);
}

function cancelarReserva(idLibro) {
  const reservas = obtenerReservas();

  const nuevasReservas = reservas.filter(
    (id) => id !== idLibro
  );

  return guardarReservas(nuevasReservas);
}

function obtenerCantidadReservas() {
  return obtenerReservas().length;
}

function actualizarContadorReservas() {
  const contador = document.getElementById("contador-prestamos");

  if (!contador) {
    return;
  }

  contador.textContent = obtenerCantidadReservas();
}

actualizarContadorReservas();
