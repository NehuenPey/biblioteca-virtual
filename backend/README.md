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
| `npm run db:studio` | Abre Prisma Studio |
| `npm run db:seed` | Ejecuta el seed configurado |

## Despliegue

Configurar las variables de entorno en el proveedor:

- `DATABASE_URL`: conexión PostgreSQL de producción.
- `JWT_SECRET`: secreto aleatorio, privado y robusto (mínimo 32 caracteres).
- `PORT`: normalmente lo asigna automáticamente el proveedor.

Antes de iniciar la aplicación por primera vez, ejecutar:

```bash
npm run db:deploy
npm start
```

No usar `prisma migrate dev` en producción. No subir `.env`, credenciales ni tokens al repositorio.

## Salud del servicio

`GET /api/health` comprueba que Express responde y que PostgreSQL acepta una consulta. Devuelve HTTP 200 cuando ambos están disponibles y HTTP 503 si la base de datos no responde.
