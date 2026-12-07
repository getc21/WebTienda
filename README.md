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
