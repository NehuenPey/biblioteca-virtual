const contenedorDestacados = document.getElementById("contenedor-destacados");

function mostrarEstadoCarga() {
  contenedorDestacados.innerHTML = `
    <p class="estado-carga">Buscando una buena historia...</p>
  `;
}

function mostrarSinDestacados() {
  contenedorDestacados.innerHTML = `
    <p class="estado-carga">En este momento no hay libros destacados.</p>
  `;
}

function renderizarLibrosDestacados(librosDestacados) {
  contenedorDestacados.innerHTML = "";

  if (librosDestacados.length === 0) {
    mostrarSinDestacados();
    return;
  }

  librosDestacados.forEach((libro) => {
    const tarjeta = document.createElement("article");
    tarjeta.classList.add("tarjeta-libro");

    const enlace = document.createElement("a");
    enlace.classList.add("tarjeta-enlace");
    enlace.href = `libro.html?id=${encodeURIComponent(libro.id)}`;

    const contenedorPortada = document.createElement("div");
    contenedorPortada.classList.add("portada-libro");

    const imagen = document.createElement("img");

    if (
      typeof libro.portada === "string" &&
      libro.portada.startsWith("/assets/img/")
    ) {
      imagen.src = libro.portada;
    }

    imagen.alt = `Portada de ${libro.titulo}`;
    imagen.loading = "lazy";

    contenedorPortada.appendChild(imagen);

    const informacion = document.createElement("div");
    informacion.classList.add("informacion-libro");

    const etiqueta = document.createElement("span");
    etiqueta.classList.add("etiqueta-destacado");
    etiqueta.textContent = "Destacado";

    const titulo = document.createElement("h3");
    titulo.textContent = libro.titulo;

    const autor = document.createElement("p");
    autor.classList.add("autor");
    autor.textContent = libro.autor;

    const genero = document.createElement("p");
    genero.classList.add("genero");
    genero.textContent = libro.genero;

    const disponibilidad = document.createElement("span");
    const disponible = Boolean(libro.disponible);

    disponibilidad.classList.add(disponible ? "disponible" : "prestado");

    disponibilidad.textContent = disponible ? "Disponible" : "Prestado";

    informacion.append(etiqueta, titulo, autor, genero, disponibilidad);

    enlace.append(contenedorPortada, informacion);
    tarjeta.appendChild(enlace);

    contenedorDestacados.appendChild(tarjeta);
  });
}

async function iniciarInicio() {
  mostrarEstadoCarga();

  try {
    const todosLosLibros = await cargarLibros();
    const destacados = todosLosLibros.filter((libro) => libro.destacado);

    renderizarLibrosDestacados(destacados);
  } catch (error) {
    mostrarErrorCarga(contenedorDestacados);
  }
}

iniciarInicio();
