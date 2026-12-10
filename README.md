# Gestión de Telas — Frontend y Proxy Make

Aplicación web para consultar el informe general del Agente IA y registrar inventario (`Inventario_color`) y movimientos (`Movimientos`) mediante el escenario existente de Make (`Sesion 11 Integration Make AI Agent`).

## Arquitectura

- **Frontend (`src/`)**: React + TypeScript + Vite. No se conecta directamente a Google Sheets ni contiene credenciales o la URL del webhook de Make en el bundle del cliente.
- **Proxy backend (`server/`)**: Express + TypeScript. Lee `MAKE_WEBHOOK_URL` desde variables de entorno del servidor, valida todos los campos antes de reenviarlos, aplica límite de frecuencia (`express-rate-limit`) y normaliza los errores de red, timeout y respuestas inválidas.
- **Contratos compartidos (`shared/contracts.ts`)**: Esquemas exactos de los 7 campos de `Inventario_color`, los 8 campos de `Movimientos` y las acciones del Router (`informe`, `registrar`, `registrar_movimiento`).

## Configuración inicial

1. Copia `.env.example` a `.env`:
   ```bash
   cp .env.example .env
   ```
2. Pega en `.env` la URL real del webhook **"Entrada frontend"** (ID 11) desde Make en `MAKE_WEBHOOK_URL=`.
3. Ejecuta en desarrollo:
   ```bash
   npm run dev
   ```
   - Frontend: `http://localhost:5173`
   - Proxy API: `http://localhost:3001`
4. Compilar y ejecutar en producción:
   ```bash
   npm run build
   npm start
   ```
5. Ejecutar pruebas y verificación de tipos:
   ```bash
   npm test
   npm run typecheck
   ```

## Desplegar en Vercel para pruebas

El proyecto está configurado para que Vercel publique el build estático de Vite (`dist/`) y ejecute las rutas `/api/*` con una función Node.js que usa el proxy Express existente.

1. Sube el repositorio a GitHub y en Vercel selecciona **Add New Project** para importarlo. Conserva los valores de build configurados en `vercel.json`: `npm run build` y directorio de salida `dist`.
2. En **Settings → Environment Variables**, agrega `MAKE_WEBHOOK_URL` con la URL del webhook de Make. Marca los entornos que vayas a probar (Preview y/o Production) y guarda el valor como secreto; no lo agregues al repositorio ni uses el prefijo `VITE_`.
3. Opcionalmente configura `MAKE_VALUES_SHAPE` (`nested` por defecto), `MAKE_REQUEST_TIMEOUT_MS` (`60000` por defecto), `RATE_LIMIT_WINDOW_MS` y `RATE_LIMIT_MAX_REQUESTS`. No configures `VITE_API_BASE_URL` para este despliegue: el frontend llama a `/api` en el mismo dominio.
4. Vuelve a desplegar después de añadir o cambiar variables. Para una URL de pruebas/Preview usa un despliegue Preview; para publicar el entorno Production, usa el despliegue de producción.

También puedes probar localmente el enrutamiento de Vercel con:
```powershell
npx vercel@latest dev
```
La CLI puede pedir vincular el proyecto. Configura la variable `MAKE_WEBHOOK_URL` para el entorno local de Vercel antes de probar solicitudes que llamen a Make.

> **Importante:** las pruebas de informes consultan Make y los formularios pueden escribir filas en Google Sheets. La URL del webhook que estaba en el ejemplo `.env.example` se retiró; si ese webhook ya estuvo en un commit o repositorio compartido, rótalo en Make y actualiza el `.env` local y la variable de Vercel con la nueva URL antes de desplegar.

## Proxy de Make en Cloudflare Workers

Firebase Hosting publica solo los archivos estáticos. Para que las rutas `/api` funcionen en producción sin exponer `MAKE_WEBHOOK_URL` al navegador, el proxy también puede ejecutarse como Cloudflare Worker. El plan gratuito tiene límites de uso; revisa las condiciones vigentes de Cloudflare antes de desplegar.

1. Inicia sesión en Cloudflare:
   ```bash
   npx --yes wrangler@4.70.0 login
   ```
2. Guarda el webhook como secreto (Wrangler lo solicitará de forma interactiva; no lo agregues al código ni al frontend):
   ```bash
   npx --yes wrangler@4.70.0 secret put MAKE_WEBHOOK_URL --config wrangler.jsonc
   ```
3. Despliega el Worker:
   ```bash
   npx --yes wrangler@4.70.0 deploy --config wrangler.jsonc
   ```
   Copia la URL `workers.dev` que imprime Wrangler.
4. Construye el frontend usando la URL del Worker y publica Hosting:
   ```powershell
   $env:VITE_API_BASE_URL = 'https://<nombre-worker>.<cuenta>.workers.dev'
   npm run build
   npx --yes firebase-tools@latest deploy --only hosting --project proyectofinal-10f07
   ```

La lista de orígenes permitidos está en `wrangler.jsonc`; actualízala si Hosting usa otro dominio. El limitador del Worker es aproximado y por IP. Si se supera el límite gratuito de Cloudflare, las solicitudes pueden dejar de procesarse hasta que se restablezca el uso o se cambie de plan.

Para probar el Worker localmente, copia `.dev.vars.example` a `.dev.vars`, define allí `MAKE_WEBHOOK_URL` sin compartir el archivo y ejecuta:
```powershell
npx --yes wrangler@4.70.0 dev --config wrangler.jsonc
```
El Worker local escucha en `http://localhost:8787`. Para dirigir la app Vite a ese Worker, inicia el frontend en otra terminal:
```powershell
$env:VITE_API_BASE_URL = 'http://localhost:8787'
npm run dev:client
```

## Pendientes que requieren configuración en Make o confirmación del negocio

1. **URL real del webhook (`MAKE_WEBHOOK_URL`)**: no viene en el Blueprint exportado y debe copiarse desde Make en `.env`.
2. **Esquema real del webhook**: confirmar si Make espera `{ action, values: { ... } }` (`MAKE_VALUES_SHAPE=nested`, por defecto) o propiedades en primer nivel (`MAKE_VALUES_SHAPE=flat`).
3. **Mapeos de escritura en Google Sheets**: configurar en Make el bloque `values` de los módulos `Add Row` ID `23` (`Inventario_color`) e ID `25` (`Movimientos`).
4. **Reglas de negocio pendientes**:
   - Generación/formato de `ID_Surtido` e `ID_Movimiento`.
   - Catálogo cerrado definitivo de `Tipo_Movimiento` (el formulario sugiere `ENTRADA`, `SALIDA`, `VENTA`, `AJUSTE` y permite ingresar otro valor confirmado).
   - Si se permiten valores cero o negativos en metrajes y cómo se calcula `Metros_Actuales`.
   - Si se debe validar existencia previa de `ID_Surtido` antes de registrar un movimiento y si `Motivo_Cliente` es obligatorio en todos los casos.
5. **Límite de consulta del agente**: las 6 herramientas de lectura del agente en Make tienen configurado `limit: 100` filas por hoja.
