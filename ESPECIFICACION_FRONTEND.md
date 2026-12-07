# ESPECIFICACIÓN FUNCIONAL Y TÉCNICA — FRONTEND DE GESTIÓN DE TELAS

**Fuente analizada:** `Sesion 11 Integration Make AI Agent.blueprint (2).json`  
**Escenario de Make:** `Sesion 11 Integration Make AI Agent`  
**Versión:** 1.0 — análisis del Blueprint recibido  
**Idioma de interfaz:** Español  
**Objetivo:** construir un frontend web para consultar el informe general y ejecutar registros de inventario y movimientos mediante la automatización existente de Make.

---

## 1. Objetivo del proyecto

Desarrollar una aplicación web de gestión para una tienda de telas que utilice la automatización existente de Make y el archivo de Google Sheets como fuente de datos.

El frontend debe ofrecer tres módulos:

1. **Informe general:** solicitar al agente de IA un análisis consolidado de la información.
2. **Registrar inventario:** agregar un nuevo surtido a la hoja `Inventario_color`.
3. **Registrar movimiento:** agregar una entrada, salida, venta o ajuste a la hoja `Movimientos`.

### Regla arquitectónica principal

No reconstruir en el frontend la lógica de Make ni duplicar las reglas de negocio del agente. Make y Google Sheets continúan siendo el motor de automatización y almacenamiento. El frontend presenta información, captura datos, envía solicitudes y muestra resultados.

No conectar el navegador directamente a Google Sheets ni incluir credenciales de Google o secretos de Make en el código cliente.

---

## 2. Arquitectura encontrada en el Blueprint

El escenario tiene dos elementos principales en el nivel superior:

- Módulo `gateway:CustomWebHook`, ID `11`, nombre de diseño: **Entrada frontend**.
- Módulo `builtin:BasicRouter`, ID `22`, que distribuye la solicitud en tres rutas.

### 2.1 Flujo general

```text
Frontend
   |
   | HTTP POST (contrato de entrada pendiente de confirmar)
   v
Make — Webhook "Entrada frontend" (ID 11)
   |
   v
Router (ID 22)
   |
   +-- action = "informe"
   |      |
   |      +-- Agente IA (ID 12)
   |      |     +-- Analizar diseños
   |      |     +-- Analizar inventario por color
   |      |     +-- Analizar movimientos
   |      |     +-- Analizar totales
   |      |     +-- Analizar semana S9
   |      |     +-- Analizar semana S10
   |      |
   |      +-- Respuesta frontend (ID 13)
   |
   +-- action = "registrar"
   |      |
   |      +-- Google Sheets: Add Row (ID 23)
   |      |     +-- Hoja: Inventario_color
   |      |
   |      +-- Respuesta frontend (ID 24)
   |
   +-- action = "registrar_movimiento"
          |
          +-- Google Sheets: Add Row (ID 25)
          |     +-- Hoja: Movimientos
          |
          +-- Respuesta frontend (ID 26)
```

Los filtros del Router comparan `11.action` con los valores indicados usando comparación de texto sin distinción entre mayúsculas y minúsculas.

### 2.2 Fuente de datos

Los módulos Google Sheets del Blueprint apuntan al mismo archivo de Google Sheets, identificado internamente en Make como **Inventario de telas**.

Hojas utilizadas:

| Hoja | Uso documentado |
|---|---|
| `Diseños` | Referencias, modelos, categorías y desempeño comercial |
| `Inventario_color` | Existencias por diseño y color |
| `Movimientos` | Entradas, salidas, ventas, fechas, metraje y rotación |
| `Totales` | Metraje vendido y metraje actual consolidado por color |
| `Resumen_S9` | Alertas, inventario y desempeño de la semana S9 |
| `Resumen_S10` | Alertas, inventario, recomendaciones y desempeño de la semana S10 |

Los módulos de consulta del agente tienen un límite configurado de 100 filas por consulta. No asumir que el informe recibe la totalidad de las filas si una hoja supera ese límite.

---

## 3. Módulo 1 — Informe general

### 3.1 Comportamiento existente

Cuando `action` es `informe`, Make ejecuta el agente de IA llamado **Agente tienda** (módulo ID `12`).

El mensaje del usuario se recibe desde `11.message`.

El agente dispone de seis herramientas de consulta de solo lectura:

| Herramienta | Hoja | Descripción |
|---|---|---|
| Analizar diseños | `Diseños` | Referencias, modelos, categorías y desempeño comercial |
| Analizar inventario por color | `Inventario_color` | Existencias por diseño y color, poco stock y reposición |
| Analizar movimientos | `Movimientos` | Entradas, salidas, ventas, fechas, metraje vendido y rotación |
| Analizar totales | `Totales` | Indicadores consolidados de metraje vendido y actual por color |
| Analizar semana S9 | `Resumen_S9` | Alertas, inventario y desempeño S9 |
| Analizar semana S10 | `Resumen_S10` | Alertas, inventario, recomendaciones y desempeño S10 |

### 3.2 Estructura solicitada al agente

El `systemPrompt` actual pide que el informe se estructure en español con:

1. Resumen ejecutivo.
2. Indicadores principales.
3. Ventas y metraje vendido.
4. Inventario y colores.
5. Diseños.
6. Movimientos y rotación.
7. Comparación S9/S10.
8. Alertas.
9. Recomendaciones.
10. Limitaciones.

El agente debe distinguir entre:
- Datos observados directamente en las hojas.
- Cálculos derivados de los datos.
- Interpretaciones o recomendaciones.

No debe inventar cifras ni conclusiones que no estén respaldadas por las hojas.

### 3.3 Diseño de pantalla recomendado

Crear una pantalla `Informe general` con:

- Título y fecha/hora de última consulta.
- Botón principal **Generar informe**.
- Estado de carga mientras Make procesa la solicitud.
- Área de resultado con formato Markdown o texto enriquecido.
- Secciones visuales para resumen, indicadores, inventario, ventas, diseños, comparaciones, alertas y recomendaciones, siempre que el contenido devuelto permita identificarlas.
- Botón para copiar el informe.
- Mensajes de error y opción de volver a intentar.

No inventar tarjetas numéricas ni gráficos con cifras que no hayan sido devueltas por el agente. Si el agente devuelve texto sin estructura, mostrarlo de forma legible y conservar el contenido íntegro.

### 3.4 Solicitud propuesta al webhook

El Blueprint confirma que el agente recibe `11.message` y que el Router utiliza `11.action`. No incluye una muestra completa del payload capturado por el webhook. Por tanto, este contrato es una propuesta que debe verificarse en Make:

```json
{
  "action": "informe",
  "message": "Genera el informe general de la tienda."
}
```

### 3.5 Respuesta existente

El módulo ID `13` responde HTTP 200 con `Content-Type: application/json` y un cuerpo equivalente a:

```json
{
  "response": "{{12.response}}"
}
```

El frontend debe leer `response` y mostrar su contenido. Tratarlo como texto, no asumir que es un objeto JSON con indicadores separados.

---

## 4. Módulo 2 — Registrar inventario

### 4.1 Comportamiento existente

El Router envía la solicitud a esta ruta cuando:

```text
action = "registrar"
```

El módulo ID `23` es `google-sheets:addRow` y agrega una fila a:

```text
Inventario_color
```

La configuración indica:
- Encabezados incluidos.
- Uso de nombres de encabezados como identificadores de columnas.
- Entrada de valores: `USER_ENTERED`.
- Inserción de filas, según la opción predeterminada del módulo.

### 4.2 Campos identificados en el esquema de escritura

El Blueprint define estos siete campos:

| Campo | Columna | Tipo en Make | Descripción funcional |
|---|---:|---|---|
| `ID_Surtido` | A | Texto | Identificador del surtido |
| `Codigo_Diseno` | B | Texto | Código del diseño |
| `Codigo_Color` | C | Texto | Código del color |
| `Nombre_Color` | D | Texto | Nombre del color |
| `Metros_Iniciales` | E | Texto | Metros iniciales del surtido |
| `Metros_Actuales` | F | Texto | Metros actuales |
| `Metros_Vendidos` | G | Texto | Metros vendidos |

Los campos están definidos como texto en el esquema de Make. El frontend puede aplicar validaciones numéricas a los campos de metraje, pero debe enviar valores compatibles con la configuración real de la hoja.

### 4.3 Formulario recomendado

Crear una pantalla o modal `Registrar inventario` con:

- ID del surtido.
- Código de diseño.
- Código de color.
- Nombre del color.
- Metros iniciales.
- Metros actuales.
- Metros vendidos.
- Botón **Registrar inventario**.

Validaciones de interfaz recomendadas:
- Todos los campos deben revisarse como obligatorios antes del envío, salvo que el negocio confirme que alguno puede quedar vacío.
- Los campos de metraje deben aceptar números válidos y no aceptar texto arbitrario.
- No generar automáticamente identificadores ni códigos sin una regla confirmada.
- No asumir que `Metros_Actuales` siempre debe ser igual a `Metros_Iniciales`; podría existir una regla de negocio no documentada.
- Mostrar un resumen de los datos y pedir confirmación antes de registrar.

### 4.4 Solicitud propuesta

```json
{
  "action": "registrar",
  "values": {
    "ID_Surtido": "ID_CONFIRMADO",
    "Codigo_Diseno": "CODIGO_DISENO",
    "Codigo_Color": "CODIGO_COLOR",
    "Nombre_Color": "NOMBRE_COLOR",
    "Metros_Iniciales": "100",
    "Metros_Actuales": "100",
    "Metros_Vendidos": "0"
  }
}
```

**Importante:** `values` es una propuesta de contrato para el frontend. El Blueprint no muestra este objeto mapeado en el módulo ID `23`; Make debe configurarse para mapear cada campo del webhook al campo correspondiente de Google Sheets.

### 4.5 Respuesta existente

El módulo ID `24` devuelve una estructura equivalente a:

```json
{
  "ok": true,
  "action": "registrar",
  "sheet": "{{23.sheetName}}",
  "rowNumber": "{{23.rowNumber}}"
}
```

El frontend debe:
- Verificar `ok === true`.
- Mostrar confirmación de registro.
- Informar la hoja y número de fila cuando estén presentes.
- No mostrar éxito si la petición falla o la respuesta no confirma el registro.

---

## 5. Módulo 3 — Registrar movimiento

### 5.1 Comportamiento existente

El Router envía la solicitud a esta ruta cuando:

```text
action = "registrar_movimiento"
```

El módulo ID `25` es `google-sheets:addRow` y agrega una fila a:

```text
Movimientos
```

La configuración indica:
- Encabezados incluidos.
- Uso de nombres de encabezados como identificadores de columnas.
- Entrada de valores: `USER_ENTERED`.
- Inserción de filas, según la opción predeterminada del módulo.

### 5.2 Campos identificados en el esquema de escritura

| Campo | Columna | Tipo en Make | Descripción funcional |
|---|---:|---|---|
| `ID_Movimiento` | A | Texto | Identificador del movimiento |
| `Fecha` | B | Texto | Fecha del movimiento |
| `ID_Surtido` | C | Texto | Identificador del surtido relacionado |
| `Codigo_Diseno` | D | Texto | Código del diseño |
| `Codigo_Color` | E | Texto | Código del color |
| `Tipo_Movimiento` | F | Texto | Tipo de movimiento |
| `Metraje_Vendido` | G | Texto | Metraje asociado al movimiento |
| `Motivo_Cliente` | H | Texto | Motivo o referencia del cliente |

El prompt del agente menciona entradas, salidas, ventas y ajustes como tipos de movimientos. El Blueprint no proporciona una lista cerrada de valores permitidos para `Tipo_Movimiento`; confirmar los valores exactos usados en la operación real antes de construir un selector definitivo.

### 5.3 Formulario recomendado

Crear una pantalla `Registrar movimiento` con:

- ID del movimiento.
- Fecha.
- ID del surtido.
- Código del diseño.
- Código del color.
- Tipo de movimiento.
- Metraje.
- Motivo/cliente.
- Botón **Registrar movimiento**.

Validaciones recomendadas:
- Fecha válida.
- Metraje numérico.
- Identificadores y códigos no inventados.
- Tipo de movimiento seleccionado de un catálogo confirmado.
- Confirmación visual antes de enviar.
- Para una venta o salida, registrar el movimiento en `Movimientos`, nunca como una nueva fila de inventario en `Inventario_color`.

### 5.4 Solicitud propuesta

```json
{
  "action": "registrar_movimiento",
  "values": {
    "ID_Movimiento": "ID_CONFIRMADO",
    "Fecha": "2026-12-07",
    "ID_Surtido": "ID_SURTIDO",
    "Codigo_Diseno": "CODIGO_DISENO",
    "Codigo_Color": "CODIGO_COLOR",
    "Tipo_Movimiento": "VENTA",
    "Metraje_Vendido": "5",
    "Motivo_Cliente": "Cliente / motivo"
  }
}
```

**Importante:** `values` es una propuesta de contrato. El Blueprint no muestra este objeto mapeado en el módulo ID `25`; Make debe configurarse para mapear los campos recibidos a Google Sheets.

### 5.5 Respuesta existente

El módulo ID `26` devuelve una estructura equivalente a:

```json
{
  "ok": true,
  "action": "registrar_movimiento",
  "sheet": "{{25.sheetName}}",
  "rowNumber": "{{25.rowNumber}}"
}
```

El frontend debe manejar esta respuesta de la misma forma que el registro de inventario.

---

## 6. Diccionario de datos de las hojas de consulta

Los siguientes encabezados se identifican en las interfaces de salida de los módulos `google-sheets:filterRows` del Blueprint.

### 6.1 Hoja `Diseños`

| Columna | Encabezado |
|---|---|
| A | `Codigo_Diseno` |
| B | `Nombre_Diseno` |
| C | `Colores_Esperados` |
| D | `Estado` |
| E | `Observaciones` |

Las columnas F a Z aparecen sin nombre definido en la interfaz exportada.

### 6.2 Hoja `Inventario_color`

| Columna | Encabezado |
|---|---|
| A | `ID_Surtido` |
| B | `Codigo_Diseno` |
| C | `Codigo_Color` |
| D | `Nombre_Color` |
| E | `Metros_Iniciales` |
| F | `Metros_Actuales` |
| G | `Metros_Vendidos` |

Las columnas H a Z aparecen sin nombre definido en la interfaz exportada.

### 6.3 Hoja `Movimientos`

| Columna | Encabezado |
|---|---|
| A | `ID_Movimiento` |
| B | `Fecha` |
| C | `ID_Surtido` |
| D | `Codigo_Diseno` |
| E | `Codigo_Color` |
| F | `Tipo_Movimiento` |
| G | `Metraje_Vendido` |
| H | `Motivo_Cliente` |

Las columnas I a Z aparecen sin nombre definido en la interfaz exportada.

### 6.4 Hoja `Totales`

| Columna | Encabezado |
|---|---|
| A | `Codigo_Color` |
| B | `Nombre_Color` |
| C | `Total_Metros_Vendidos` |
| D | `Total_Metros_Actuales` |

Las columnas E a Z aparecen sin nombre definido en la interfaz exportada.

### 6.5 Hoja `Resumen_S9`

| Columna | Encabezado |
|---|---|
| A | `ID_Surtido` |
| B | `Codigo_Diseno` |
| C | `Codigo_Color` |
| D | `Nombre_Color` |
| E | `Metros_Iniciales` |
| F | `Metros_Actuales` |
| G | `Alerta` |
| H | `Detalle_Alerta` |

Las columnas I a Z aparecen sin nombre definido en la interfaz exportada.

### 6.6 Hoja `Resumen_S10`

| Columna | Encabezado |
|---|---|
| A | `Codigo_Color` |
| B | `Nombre_Color` |
| C | `Estado` |
| D | `Total_Metros_Vendidos` |
| E | `Total_Metros_Actuales` |
| F | `Recomendacion` |

Las columnas G a Z aparecen sin nombre definido en la interfaz exportada.

---

## 7. Contratos de integración y comportamiento HTTP

### 7.1 URL del webhook

El Blueprint exportado no contiene una URL pública utilizable del webhook. La URL debe copiarse desde la configuración del webhook en Make. No inventar ni construir una URL.

### 7.2 Método y contenido

Los módulos de respuesta declaran:
- HTTP status: `200`.
- `Content-Type: application/json`.
- Métodos CORS declarados: `POST, OPTIONS`.
- Encabezado CORS `Access-Control-Allow-Origin: *`.
- Encabezado CORS `Access-Control-Allow-Headers: Content-Type`.

El frontend debe utilizar `POST` con cuerpo JSON, sujeto a la confirmación del esquema real del webhook.

### 7.3 Seguridad recomendada

La configuración exportada declara `Access-Control-Allow-Origin: *`. CORS no es un mecanismo de autenticación.

Para producción:
- No exponer secretos ni credenciales en el bundle del frontend.
- Preferir un backend/proxy propio entre el navegador y Make.
- Guardar la URL del webhook como variable de entorno del servidor, no como secreto dentro del frontend.
- Implementar autenticación y autorización en el backend/proxy.
- Validar los campos en el servidor antes de llamar a Make.
- Limitar frecuencia de solicitudes y registrar errores.
- Restringir orígenes CORS a los dominios reales cuando la arquitectura lo permita.
- No registrar tokens ni datos sensibles en logs.

Si se decide llamar a Make directamente desde el navegador, revisar primero los riesgos de exponer la URL del webhook y las restricciones CORS reales de la cuenta/escenario.

### 7.4 Errores

El frontend debe contemplar:
- Error de red.
- Timeout o ejecución prolongada de Make.
- Respuesta HTTP no exitosa.
- Respuesta vacía o JSON inválido.
- Respuesta de registro sin `ok: true`.
- Solicitud con datos incompletos.
- Acción no reconocida o sin ruta coincidente.

No presentar una operación como exitosa hasta recibir una respuesta que lo confirme.

---

## 8. Diseño funcional propuesto

### Navegación principal

Crear una aplicación con navegación lateral o superior y tres secciones:

1. `Informe general`
2. `Registrar inventario`
3. `Registrar movimiento`

Incluir:
- Nombre del sistema.
- Indicador de conexión/estado cuando pueda verificarse.
- Diseño adaptable a escritorio, tablet y móvil.
- Estados de carga, éxito, error y confirmación.
- Formularios accesibles, con etiquetas visibles y mensajes de validación.

### Experiencia del informe

- El usuario entra a `Informe general`.
- Presiona `Generar informe`.
- El frontend envía `action: "informe"` y un `message`.
- Muestra un estado de procesamiento.
- Recibe `response`.
- Presenta el informe completo, legible y en español.

### Experiencia de registro

- El usuario abre el formulario correspondiente.
- Completa los campos.
- Revisa el resumen de confirmación.
- Confirma el envío.
- El frontend envía la acción y los valores acordados.
- Muestra el resultado devuelto por Make.
- Limpia el formulario únicamente después de una confirmación exitosa.

No agregar operaciones de edición o eliminación: el Blueprint recibido solo documenta consultas y altas de filas.

---

## 9. Hallazgos, limitaciones y tareas pendientes

Esta sección es especialmente importante: el agente de desarrollo debe respetarla y no asumir que los puntos pendientes ya están resueltos.

### 9.1 Mapeo de escritura no configurado en el Blueprint exportado

Los módulos ID `23` y `25` contienen la configuración de Google Sheets y sus esquemas de campos, pero el objeto `mapper` exportado no incluye el bloque `values` con el mapeo de los datos de entrada.

**Consecuencia:** no se puede afirmar, basándose únicamente en este archivo, que Make ya esté recibiendo y escribiendo los ocho campos del movimiento o los siete campos de inventario.

**Acción requerida:** configurar en Make los mapeos de cada campo y probar ambas rutas con datos de prueba.

### 9.2 Estructura real del webhook pendiente de confirmar

El Blueprint identifica las referencias `11.action` y `11.message`, pero no incluye un ejemplo completo del payload de entrada capturado por el webhook.

**Acción requerida:** abrir el webhook en Make, revisar su estructura de datos y confirmar cómo se reciben los campos anidados de `values` o si se recibirán como propiedades de primer nivel.

### 9.3 URL real del webhook pendiente

Obtener la URL desde Make. No está disponible en el Blueprint exportado.

### 9.4 Identificadores y reglas de negocio pendientes

El archivo no especifica:
- Cómo generar `ID_Surtido`.
- Cómo generar `ID_Movimiento`.
- Catálogo cerrado de `Tipo_Movimiento`.
- Formato definitivo de fecha esperado por la hoja.
- Si se permiten valores cero o negativos en los metrajes.
- Reglas para calcular `Metros_Actuales`.
- Reglas para validar que un `ID_Surtido` exista antes de registrar un movimiento.
- Si el motivo/cliente es obligatorio para todos los movimientos.

No inventar estas reglas. Mantener la interfaz preparada para configurarlas cuando el propietario del proceso las confirme.

### 9.5 Límites de consulta

Cada herramienta de lectura del agente tiene `limit: 100`. Verificar si ese límite es suficiente para el volumen real de datos y ampliar/paginar las consultas en Make si corresponde.

### 9.6 Formato del informe

El agente está configurado con `outputType: text`. El frontend debe soportar texto como formato base. Una futura evolución puede solicitar salida estructurada (JSON/schema), pero requerirá cambiar y probar la configuración del módulo de Make.

### 9.7 Historial conversacional

El agente tiene `threadId` vacío en el mapeo exportado. No asumir que existe continuidad de conversación entre llamadas. Para un informe independiente, esto puede ser aceptable.

---

## 10. Plan de implementación recomendado

### Fase 1 — Preparar Make

1. Confirmar la URL y el esquema de entrada del webhook.
2. Configurar el mapeo de `Inventario_color`.
3. Configurar el mapeo de `Movimientos`.
4. Confirmar las reglas de IDs, fechas y tipos de movimiento.
5. Ejecutar pruebas individuales de las tres rutas.
6. Verificar las respuestas HTTP reales.

### Fase 2 — Construir frontend

1. Crear estructura general y navegación.
2. Construir la pantalla de informe.
3. Construir formulario de inventario.
4. Construir formulario de movimientos.
5. Implementar capa de comunicación con backend/proxy o webhook.
6. Implementar estados, validaciones y manejo de errores.
7. Adaptar diseño a móvil y escritorio.

### Fase 3 — Pruebas de aceptación

- [ ] Generar informe y mostrar el campo `response`.
- [ ] Comprobar que el informe consulta las seis hojas esperadas.
- [ ] Registrar un inventario de prueba y verificar la nueva fila.
- [ ] Registrar un movimiento de prueba y verificar la nueva fila.
- [ ] Comprobar que los valores quedan en las columnas correctas.
- [ ] Comprobar que los formularios no se limpian cuando falla la operación.
- [ ] Comprobar errores de red y respuestas inválidas.
- [ ] Verificar que no se exponen credenciales en el navegador.
- [ ] Probar en escritorio y móvil.

---

## 11. Instrucciones directas para el agente de IA de desarrollo

Actúa como ingeniero senior full-stack y construye una aplicación web de gestión de inventario y movimientos para una tienda de telas, basándote estrictamente en esta especificación.

### Reglas obligatorias

1. Antes de programar, inspecciona el repositorio existente y conserva su stack, convenciones y estructura cuando sea razonable.
2. No inventes datos, credenciales, URL del webhook, IDs, catálogos ni reglas de negocio.
3. Mantén Make como motor de automatización y Google Sheets como almacenamiento existente.
4. Implementa tres módulos: Informe general, Registrar inventario y Registrar movimiento.
5. El informe debe presentar el texto recibido en `response`; no simular cifras.
6. Los formularios deben respetar exactamente los nombres de campos documentados.
7. No habilites edición ni eliminación porque no están contempladas en el Blueprint.
8. No marques una operación como exitosa sin confirmación del servidor.
9. Aísla la integración HTTP en un servicio o capa API, no disperses llamadas por los componentes.
10. Usa variables de entorno para la configuración y nunca expongas secretos en el código cliente.
11. Si falta la URL, el esquema del webhook o el mapeo de escritura, deja la integración parametrizada y documenta el dato pendiente. No inventes valores para hacerla parecer funcional.
12. Escribe pruebas para validaciones y estados de respuesta.

### Resultado esperado

Una aplicación web funcional, clara y adaptable, que permita:
- Consultar el informe general generado por el agente de Make.
- Registrar nuevas existencias/surtidos en `Inventario_color`.
- Registrar entradas, salidas, ventas o ajustes en `Movimientos`, utilizando los valores de tipo de movimiento que confirme el negocio.

Antes de dar por terminada la implementación, presenta una lista de los pendientes que requieren configuración en Make o confirmación del propietario del sistema.

---

## 12. Referencia técnica del Blueprint

| Elemento | ID | Configuración |
|---|---:|---|
| Webhook de entrada | 11 | `gateway:CustomWebHook` |
| Router | 22 | `builtin:BasicRouter` |
| Agente tienda | 12 | `ai-local-agent:RunLocalAIAgent` |
| Respuesta informe | 13 | `gateway:WebhookRespond` |
| Alta inventario | 23 | `google-sheets:addRow` |
| Respuesta inventario | 24 | `gateway:WebhookRespond` |
| Alta movimiento | 25 | `google-sheets:addRow` |
| Respuesta movimiento | 26 | `gateway:WebhookRespond` |

### Acciones exactas del Router

| Acción recibida | Ruta |
|---|---|
| `informe` | Agente IA |
| `registrar` | Alta en `Inventario_color` |
| `registrar_movimiento` | Alta en `Movimientos` |

**Fin de la especificación.**
