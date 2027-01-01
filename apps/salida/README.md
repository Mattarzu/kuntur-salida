# Kuntur Salida y Weather Peer

Cada carpeta de app es una raíz estática independiente. Sin compilación.
Para probar la interfaz desde la raíz del repositorio con Node 20+ y Python 3:

```sh
node --test apps/salida/*.test.js
python -m http.server 8080 --bind 127.0.0.1
```

Abrí [Salida](http://127.0.0.1:8080/apps/salida/) y [Weather Peer](http://127.0.0.1:8080/apps/weather-peer/).
El menú del nombre cambia el sendero. Los cuatro puntos son referencias aproximadas.
Las distancias, tiempos y curvas de los presets son ejemplos sintéticos. El mapa muestra
solo el punto o los datos del GPX. El informe de demo sigue siendo ficticio aunque se
actualicen las observaciones. La descarga de texto guarda el estado del equipo y la
advertencia para leerlos sin conexión. La impresión permite guardar un PDF.

## Regresión con A y B

Con Chromium y `playwright-core` disponible para Node, ejecutá desde la raíz
`node apps/salida/browser-check.cjs`. Podés indicar la ruta del navegador con
`CHROMIUM`. La rama ya incluye A y B desde main. Para ejecutar en conjunto
las pruebas de los paquetes, el Worker y la aplicación, usá
`node --test "packages/**/*.test.js" "workers/**/*.test.js" apps/salida/*.test.js`.

El navegador carga el parser real, prueba también la vista previa sin el paquete y
ejecuta las rutas HTTP de chat y visión con el Worker de B en Node. Las respuestas
de Open-Meteo, Gemini y el proveedor personal son simuladas. No requiere credenciales.
La prueba compara la descarga TXT con el texto enviado a la API de voz simulada.
También cubre el consentimiento, el foco al enviar con Enter y al cambiar de campo
durante una consulta, los errores de esquema y las fechas inválidas.

## Dos orígenes y configuración

- Las direcciones previstas son **ejemplos**. Reemplazá `https://kuntur-salida.pages.dev`
  y `https://kuntur-weather-peer.pages.dev` por los orígenes finales al desplegar.
  El origen del peer aparece en `agent-manifest.json` y `links.json` de Salida.
  Conservá el sufijo `/kuntur_weather_peer`. El Worker debe permitir los orígenes reales.
- Para probar la composición local, en una copia de prueba de esos dos JSON cambiá el
  origen del peer por `http://127.0.0.1:8081` y serví la segunda raíz con CORS, por
  ejemplo con `npx http-server apps/weather-peer -a 127.0.0.1 -p 8081 --cors -c-1`.
  Consultá el clima y cancelá primero. Solo al aceptar se solicitan los dos JSON del
  segundo origen y las 24 horas a Open-Meteo. Revisá la red en las herramientas del
  navegador. En Pages los dos archivos `_headers` habilitan CORS para JSON públicos.
- `window.KUNTUR_CONFIG.proxyBase` en `config.js` es el origen HTTPS del Worker sin
  barra final. Vacío activa la demo. Completá también `llm_router.base_url` con el
  origen del Worker seguido de `/api/v1` si se usa un proveedor en otro origen.
  El alias de modelo lo resuelve el Worker. Con permiso, Salida pide el informe por
  `POST /api/v1/chat/completions` o, si hay foto, por `POST /api/v1/vision`.
  La imagen se vuelve a codificar localmente como JPEG sin metadatos.
- Para BYOK, abrí **AI model settings** e indicá la URL base (incluido el prefijo de API),
  el identificador del modelo y la clave personal. Se necesita soporte para CORS y
  `response_format: json_object`. La clave se conserva solo en memoria. Se borra al
  recargar o con **Borrar**. Se envía exclusivamente en la cabecera de autorización
  del proveedor seleccionado. Este modo no envía la foto. No guardes claves en archivos.
  El navegador comprueba el esquema y filtra el resumen, los motivos, los riesgos,
  el equipo y `readAloud` antes de publicar el informe, tanto con BYOK como
  con el Worker. El filtro local de contenido de `js/content.js` amplía el
  vocabulario cubierto por el Worker. Es de mejor esfuerzo. Normaliza tildes,
  espacios y caracteres invisibles, pero puede omitir expresiones desconocidas
  o rechazar términos ambiguos. Solo protege lo que publica Salida.
- El adaptador busca `../../packages/trails/index.js` desde el documento. Al servir
  solo Salida, incluí los módulos de A en `/packages/trails/` o ajustá
  `window.KUNTUR_CONFIG.trailsUrl` a su ruta en el mismo origen. Sin ellos queda la
  previsualización de puntos y elevaciones, sin calcular tiempos ni desnivel.
  En esa vista, las coordenadas y las alturas presentes deben ser decimales válidos.
  Si un valor falla, se rechaza el archivo entero y se conserva la selección anterior.
  Los errores del parser instalado no activan el modo de vista previa.
  El adaptador usa las grabaciones de `parseGpx` para distinguir un cero medido
  de una altura ausente y recuperar los cortes en los puntos de `buildProfile`.
  Con alturas parciales solo se muestran los valores medidos, sin desnivel total
  ni duración. La consulta usa el primer punto y omite `elevation` si falta su altura.

## Ejecución en el navegador

Runtime mínimo propio para las dos redes de datos del
[perfil MVP 0.3](https://github.com/cognizant-ai-labs/agentic-web/blob/main/docs/worldwide_agentic_web_mvp_spec.md).
`js/runtime.js` y `../weather-peer/runtime.js` son copias idénticas comprobadas por test
para servir cada raíz por separado. La API `loadNetwork` selecciona por nombre exacto.
`execute` recorre las dependencias declaradas y despacha acciones locales de lectura.
`forecast` ejecuta pronostico → observador → website_open_meteo. En Salida,
planificar combina terreno → website_perfil con la red del clima. La síntesis con
modelo está en Salida. El peer siempre es determinístico. El adaptador admite estos
grafos y sus esquemas numéricos, sin MCP, streaming, escrituras ni ejecución de código
remoto. Los nombres de agentes y las referencias internas se resuelven desde el
grafo. Las capacidades locales se seleccionan por `toolbox`. Se exige un objeto
con `lat` y `lon` numéricos obligatorios y `ele` opcional. Se validan también
`minimum`, `maximum`, `enum` y `additionalProperties` booleano. Otros operadores
se rechazan antes de ejecutar acciones.

La serie debe tener 24 horas locales consecutivas. Si se repite o se salta
una hora local, el pronóstico se rechaza porque las muestras no traen el
desplazamiento horario individual. El contrato B solo expresa horas en
`safeWindow`. Para mostrar una ventana, el resumen debe identificar la fecha
de la primera muestra como AAAA-MM-DD y las dos horas deben caer dentro del
intervalo de datos de ese día. En los cinco campos de texto, `js/schedule.js`
contrasta cada hora con los extremos verificados y exige que los rangos los
repitan en orden. Reconoce formatos como `3:00`, `03:00`, `3 am`, `de 3 a 4`
y `entre las 3 y las 4`. Una hora de la madrugada no se traslada al día siguiente
para hacerla encajar. Con dos horas nulas se admite un informe sin propuesta
horaria. La detección usa patrones de lenguaje y unidades para distinguir
horarios de cantidades y duraciones. Las frases ambiguas pueden clasificarse mal.

Si la propuesta es incompleta, incompatible con la decisión o imposible de verificar,
se descarta el informe entero. Lo mismo ocurre ante contenido no permitido.
La tarjeta “Solo clima” conserva el pronóstico y muestra “Sin definir”.
La voz, la impresión y el TXT usan esa misma tarjeta.

Se autoriza un solo salto, con consentimiento por consulta. Las operaciones son
secuenciales, con límites por grafo y máximos de 10 invocaciones, 10 solicitudes
y 45 segundos por ejecución. Se rechazan redirecciones. Al peer solo van solicitudes
públicas sin credenciales. A la acción meteorológica solo pasan latitud, longitud y
altura opcional. El proveedor recibe pronóstico y métricas disponibles, sin GPX
crudo ni nombre del archivo. El sitio del peer no puede seleccionar el proveedor.
Para probar el rechazo, en copias locales cambiá el nombre de la red, referenciá
al agente padre desde su hijo, reducí max_steps a 1 o elegí un origen fuera de la lista.

## Componentes y datos

Ilustración de terreno generada para este proyecto y símbolos SVG propios.
Barlow y Barlow Condensed desde Google Fonts. Leaflet 1.9.4 (unpkg con SRI) y
[OpenTopoMap](https://opentopomap.org/) con atribución en el mapa a OpenStreetMap,
SRTM y OpenTopoMap. El mapa requiere conexión y solicita teselas de la zona visible.
[Open-Meteo](https://open-meteo.com/en/docs) provee CAPE, ráfagas a 10 m,
precipitación horaria y temperatura a 2 m para la altitud solicitada mediante
el parámetro elevation. Se usan zona local automática y unidades métricas.
La voz usa Web Speech API y depende de las voces del navegador.
