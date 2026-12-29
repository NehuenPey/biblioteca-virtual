# Papiro — Biblioteca Virtual

Papiro es una biblioteca virtual desarrollada como proyecto full stack. Permite explorar un catálogo, consultar fichas de libros, guardar favoritos, publicar reseñas y gestionar solicitudes y devoluciones de préstamos. Incluye autenticación por roles y un panel administrativo.

## Tecnologías

- **Frontend:** HTML, CSS y JavaScript.
- **Backend:** Node.js y Express.
- **Base de datos:** PostgreSQL.
- **ORM:** Prisma.
- **Autenticación:** JWT y bcrypt.

## Estructura

- `assets/`: estilos, scripts e imágenes del frontend.
- `backend/routers/`: endpoints de la API REST.
- `backend/src/services/`: servicios de negocio.
- `backend/prisma/`: esquema y migraciones de base de datos.
- `backend/server.js`: servidor Express y entrega del frontend.

## Inicio rápido

Consultar [backend/README.md](backend/README.md) para instalar dependencias, configurar PostgreSQL, aplicar migraciones e iniciar el servidor local.

## API

La API utiliza el prefijo `/api`. El endpoint `GET /api/health` permite comprobar la disponibilidad del servidor y de PostgreSQL.

## Roles

- **READER:** explorar libros, gestionar favoritos, publicar reseñas y solicitar préstamos.
- **ADMIN:** administrar libros, ejemplares, préstamos, reseñas y consultar estadísticas.

## Estado

Proyecto en desarrollo. Las funcionalidades y el despliegue deben validarse antes de utilizarse como servicio de producción.

## Seguridad

No subir archivos `.env`, contraseñas, tokens ni credenciales al repositorio.
