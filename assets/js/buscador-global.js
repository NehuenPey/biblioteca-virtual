const formularioBuscador = document.getElementById("buscador-global");
const inputBuscador = document.getElementById("busqueda-global");

if (formularioBuscador && inputBuscador) {
  const sugerencias = document.createElement("div");

  sugerencias.className = "buscador-sugerencias";
  sugerencias.id = "sugerencias-buscador";
  sugerencias.setAttribute("role", "listbox");
  sugerencias.hidden = true;

  formularioBuscador.appendChild(sugerencias);

  inputBuscador.setAttribute("autocomplete", "off");
  inputBuscador.setAttribute("aria-autocomplete", "list");
  inputBuscador.setAttribute("aria-controls", sugerencias.id);
  inputBuscador.setAttribute("aria-expanded", "false");

  let temporizador = null;
  let resultadosActuales = [];
  let indiceActivo = -1;

  function normalizarTexto(valor = "") {
    return String(valor)
      .normalize("NFD")
      .replace(/[\u0300-\u036f]/g, "")
      .toLocaleLowerCase("es")
      .trim();
  }

  function cerrarSugerencias() {
    sugerencias.replaceChildren();
    sugerencias.hidden = true;
    inputBuscador.setAttribute("aria-expanded", "false");
    inputBuscador.removeAttribute("aria-activedescendant");

    resultadosActuales = [];
    indiceActivo = -1;
  }

  function mostrarMensaje(mensaje) {
    const estado = document.createElement("p");

    estado.className = "buscador-sin-resultados";
    estado.textContent = mensaje;

    sugerencias.replaceChildren(estado);
    sugerencias.hidden = false;

    inputBuscador.setAttribute("aria-expanded", "true");
  }

  function actualizarSeleccion() {
    const opciones = sugerencias.querySelectorAll(".buscador-sugerencia");

    opciones.forEach((opcion, indice) => {
      const activo = indice === indiceActivo;

      opcion.classList.toggle("activo", activo);
      opcion.setAttribute("aria-selected", String(activo));
    });

    if (indiceActivo >= 0 && opciones[indiceActivo]) {
      inputBuscador.setAttribute(
        "aria-activedescendant",
        opciones[indiceActivo].id,
      );

      opciones[indiceActivo].scrollIntoView({
        block: "nearest",
      });
    } else {
      inputBuscador.removeAttribute("aria-activedescendant");
    }
  }

  function seleccionarLibro(libro) {
    window.location.href = `libro.html?id=${encodeURIComponent(libro.id)}`;
  }

  function crearSugerencia(libro, indice) {
    const boton = document.createElement("button");

    boton.type = "button";
    boton.className = "buscador-sugerencia";
    boton.id = `sugerencia-libro-${indice}`;
    boton.setAttribute("role", "option");
    boton.setAttribute("aria-selected", "false");

    if (
      typeof libro.portada === "string" &&
      libro.portada.startsWith("/assets/img/")
    ) {
      const imagen = document.createElement("img");

      imagen.src = libro.portada;
      imagen.alt = "";
      imagen.loading = "lazy";

      boton.appendChild(imagen);
    }

    const informacion = document.createElement("span");
    informacion.className = "buscador-sugerencia-info";

    const titulo = document.createElement("strong");
    titulo.textContent = libro.titulo || "Sin título";

    const autor = document.createElement("span");
    autor.textContent = libro.autor || "Autor desconocido";

    const genero = document.createElement("small");
    genero.textContent = libro.genero || "";

    informacion.append(titulo, autor, genero);
    boton.appendChild(informacion);

    boton.addEventListener("click", () => {
      seleccionarLibro(libro);
    });

    return boton;
  }

  function renderizarSugerencias(lista) {
    resultadosActuales = lista;
    indiceActivo = -1;

    if (lista.length === 0) {
      mostrarMensaje("No se encontraron libros.");
      return;
    }

    const fragmento = document.createDocumentFragment();

    lista.forEach((libro, indice) => {
      fragmento.appendChild(crearSugerencia(libro, indice));
    });

    sugerencias.replaceChildren(fragmento);
    sugerencias.hidden = false;

    inputBuscador.setAttribute("aria-expanded", "true");
  }

  async function buscarLibros(termino) {
    try {
      const catalogo = await cargarLibros();
      const busqueda = normalizarTexto(termino);

      const resultados = catalogo
        .filter(libro => normalizarTexto(libro.titulo).startsWith(busqueda))
        .slice(0, 5);

      renderizarSugerencias(resultados);
    } catch (error) {
      console.error("Error en el buscador global:", error);

      mostrarMensaje("No pudimos cargar las sugerencias.");
    }
  }

  inputBuscador.addEventListener("input", () => {
    clearTimeout(temporizador);

    const termino = inputBuscador.value.trim();

    if (termino.length < 2) {
      cerrarSugerencias();
      return;
    }

    temporizador = setTimeout(() => {
      buscarLibros(termino);
    }, 250);
  });

  inputBuscador.addEventListener("keydown", (evento) => {
    if (sugerencias.hidden || resultadosActuales.length === 0) {
      if (evento.key === "Escape") {
        cerrarSugerencias();
      }

      return;
    }

    if (evento.key === "ArrowDown") {
      evento.preventDefault();

      indiceActivo = (indiceActivo + 1) % resultadosActuales.length;

      actualizarSeleccion();
    }

    if (evento.key === "ArrowUp") {
      evento.preventDefault();

      indiceActivo =
        indiceActivo <= 0 ? resultadosActuales.length - 1 : indiceActivo - 1;

      actualizarSeleccion();
    }

    if (evento.key === "Enter" && indiceActivo >= 0) {
      evento.preventDefault();

      seleccionarLibro(resultadosActuales[indiceActivo]);
    }

    if (evento.key === "Escape") {
      cerrarSugerencias();
    }
  });

  document.addEventListener("click", (evento) => {
    if (!formularioBuscador.contains(evento.target)) {
      cerrarSugerencias();
    }
  });

  inputBuscador.addEventListener("focus", () => {
    if (
      inputBuscador.value.trim().length >= 2 &&
      resultadosActuales.length > 0
    ) {
      sugerencias.hidden = false;
      inputBuscador.setAttribute("aria-expanded", "true");
    }
  });
}


// Apertura del buscador desplegable sin modificar el alto del navbar.
const botonAbrirBuscador = document.getElementById("abrir-buscador-global");

if (formularioBuscador && inputBuscador && botonAbrirBuscador) {
  function abrirBuscador() {
    formularioBuscador.hidden = false;
    botonAbrirBuscador.setAttribute("aria-expanded", "true");
    inputBuscador.focus();
  }

  function cerrarBuscador() {
    formularioBuscador.hidden = true;
    botonAbrirBuscador.setAttribute("aria-expanded", "false");
    cerrarSugerencias();
  }

  botonAbrirBuscador.addEventListener("click", () => {
    if (formularioBuscador.hidden) abrirBuscador();
    else cerrarBuscador();
  });

  document.addEventListener("click", (evento) => {
    const contenedor = document.querySelector(".buscador-global-contenedor");
    if (contenedor && !contenedor.contains(evento.target)) cerrarBuscador();
  });

  document.addEventListener("keydown", (evento) => {
    if (evento.key === "Escape" && !formularioBuscador.hidden) {
      cerrarBuscador();
      botonAbrirBuscador.focus();
    }
  });
}
