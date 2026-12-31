# Papiro — Backend

API REST de la Biblioteca Virtual Papiro. El servidor Express también entrega el frontend estático desde la raíz del repositorio.

## Requisitos

- Node.js 18.18 o superior.
- PostgreSQL 14 o superior.
- npm.

## Configuración local

1. Desde esta carpeta, instalar dependencias:

   ```bash
   npm install
   ```

2. Copiar `.env.example` como `.env` y configurar `DATABASE_URL` y `JWT_SECRET`.

3. Crear la base de datos PostgreSQL local indicada en `DATABASE_URL`.

4. Generar Prisma Client:

   ```bash
   npm run db:generate
   ```

5. Aplicar las migraciones en desarrollo:

   ```bash
   npm run db:migrate
   ```

6. Iniciar el servidor:

   ```bash
   npm run dev
   ```

El sitio queda disponible en `http://localhost:4000` (o en el puerto definido por `PORT`).

## Comandos

| Comando | Uso |
|---|---|
| `npm run dev` | Servidor de desarrollo con Nodemon |
| `npm start` | Servidor de producción |
| `npm run db:generate` | Genera Prisma Client |
| `npm run db:migrate` | Crea/aplica migraciones en desarrollo |
| `npm run db:deploy` | Aplica migraciones existentes en producción |
| `npm run db:validate` | Valida el schema de Prisma |
| `npm run db:studio` | Abre Prisma Studio |
| `npm run db:seed` | Ejecuta el seed configurado |
| `npm run check:syntax` | Comprueba la sintaxis de los archivos JavaScript |
| `npm test` | Ejecuta pruebas unitarias integradas de Node.js |
| `npm run test:notifications` | Comprueba la creación de una notificación con la base de datos (requiere un ADMIN activo; revierte el registro de prueba) |

## Catálogo e inventario de ejemplares

- El alta de libros es exclusiva de ADMIN y acepta un stock inicial entero entre 0 y 5000. La creación del libro y sus ejemplares se realiza en una única transacción.
- Cada ejemplar se registra como `BookCopy`, con código de inventario individual. El stock no es un contador independiente.
- `GET /api/libros` y `GET /api/libros/:id` informan `stockRegistrado` (incluye retirados), `stockTotal` (no retirados), `stockDisponible`, `stockReservado`, `stockPrestado` y `stockMantenimiento`.
- `GET /api/libros/:id/ejemplares` diferencia las solicitudes abiertas y devuelve `estadoPrestamoAbierto`; la pantalla `admin-inventario.html` permite filtrar copias, actualizar el stock y cambiar estados permitidos sin interferir con préstamos abiertos.
- Los ejemplares retirados son terminales: no se reactivan; para reponer una unidad se registra una copia nueva.
- `PUT /api/libros/:id/stock` recibe `{ "cantidad": n }`. Al aumentar, crea ejemplares nuevos. Al reducir, solo retira ejemplares disponibles; nunca modifica ejemplares prestados ni elimina historial. Si no hay suficientes disponibles, responde HTTP 409.
- El catálogo muestra «Últimas 10 unidades» cuando quedan entre 1 y 10 ejemplares disponibles. El detalle muestra stock total y disponible.
- El formulario administrativo admite portadas JPG, PNG y WebP de hasta 1 MB. El backend valida el tipo declarado, la firma binaria y el tamaño antes de persistir la imagen como data URL en PostgreSQL. La validación también se aplica al endpoint de edición. Es una solución simple para el tamaño actual del proyecto; para una biblioteca de gran escala conviene migrar a almacenamiento de objetos (S3/Cloudinary u otro) y guardar solo la URL.

## Paginación de préstamos administrativos

El endpoint `GET /api/prestamos` admite `page`, `limit` (máximo 50) y `estado`. El filtrado, el conteo y la paginación se realizan en PostgreSQL; la respuesta incluye `total`, `page`, `limit`, `totalPages` y `prestamos`.

## Integridad de préstamos en PostgreSQL

La migración `20261231110000_harden_loan_integrity` aplica estas garantías:

- Un ejemplar no puede tener más de un préstamo abierto (`PENDING`, `APPROVED`, `ACTIVE` u `OVERDUE`). Los estados `REJECTED`, `CANCELLED` y `RETURNED` no bloquean nuevas solicitudes.
- La fecha de devolución requiere una fecha de entrega y no puede ser anterior a ella.
- Un préstamo `RETURNED` debe tener registradas las fechas de entrega y devolución.
- Una fecha de vencimiento anterior a la fecha de entrega está permitida: representa un préstamo devuelto tarde y no es una inconsistencia.

Antes de crear el índice y los CHECK, la migración audita los préstamos abiertos duplicados y las fechas/estados de devolución incompatibles. Se detiene con los IDs afectados si encuentra conflictos. No borra ni corrige datos automáticamente. También está disponible la consulta de solo lectura `prisma/audits/loan-integrity-preflight.sql` para revisar estos conflictos desde pgAdmin antes de desplegar. Resolver cualquier conflicto de forma explícita y volver a ejecutar `npm run db:deploy`.

El índice parcial se define en SQL porque Prisma Schema no representa índices parciales. Las transacciones de creación y cambio de estado de préstamos usan aislamiento `Serializable`; los conflictos de serialización se responden como HTTP 409 para que el cliente pueda reintentar.

## Configuración de Prisma

La configuración de Prisma CLI está centralizada en `prisma.config.ts`. El archivo carga las variables de `.env`, define el schema, las migraciones y el comando de seed. Esto evita depender de la propiedad obsoleta `package.json#prisma`.

## Seguridad HTTP y autenticación

- Se aplican cabeceras defensivas HTTP básicas (anti-sniffing, anti-frame, política de referencia y permisos del navegador). Es una protección base, no una implementación completa de Helmet ni una Content Security Policy.
- El cuerpo JSON está limitado a 2 MB para permitir portadas de hasta 1 MB codificadas como data URL.
- El endpoint de login admite hasta 10 intentos por IP cada 15 minutos y responde HTTP 429 al superar el límite.
- El limitador es local al proceso. Si se despliegan varias instancias, se debe reemplazar por un limitador compartido (por ejemplo, Redis).
- En producción se confía en un proxy inverso. La configuración actual asume un único proxy delante de Express; revisar ese valor si el proveedor utiliza otra topología.

## Despliegue

Configurar las variables de entorno en el proveedor:

- `DATABASE_URL`: conexión PostgreSQL de producción.
- `JWT_SECRET`: secreto aleatorio, privado y robusto (mínimo 32 caracteres).
- `PORT`: normalmente lo asigna automáticamente el proveedor.
- `NODE_ENV=production`: activa la configuración de proxy para obtener la IP del cliente detrás del proxy.

Antes de iniciar la aplicación por primera vez, ejecutar:

```bash
npm run db:deploy
npm start
```

No usar `prisma migrate dev` en producción. No subir `.env`, credenciales ni tokens al repositorio.

## Salud del servicio

`GET /api/health` comprueba que Express responde y que PostgreSQL acepta una consulta. Devuelve HTTP 200 cuando ambos están disponibles y HTTP 503 si la base de datos no responde.
