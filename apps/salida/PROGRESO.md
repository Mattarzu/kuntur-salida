# Porción C · Matt · feat/ui-accesible

Contrato de aceptación sobre ec980a9. Dos sitios estáticos nuevos en apps/salida y apps/weather-peer.
Probar selector, coordenadas, GPX, SVG y mapa, foto, informe, voz, teclado, descarga e impresión,
dos anchos, consentimiento entre orígenes, datos horarios, contratos A/B, BYOK y rechazo de
errores de red y presupuesto. Sin despliegue, cambios en otras porciones ni credenciales.
Referencia inicial de npm test en Node 26: 0 pruebas. Verificar con npm test,
node --test apps/salida/*.test.js, Chromium, git diff --cached --check y gitleaks dir . --redact.
Hasta cuatro rondas de revisión con hallazgos Medium+ bloqueantes. Entrega por SHA y PR borrador.

- Revisados documentos y PR abiertos. Sin parser en main. Gitleaks ausente del PATH inicial,
  binario temporal verificado con SHA256 del release 8.30.1.
- Ronda 1. Chromium mostró desborde a 320 px y marcador tapado por estilos SVG. Se acotó el selector y se revisó el encabezado. Sin desborde de 320 a 1440 px, con y sin ampliación. Mapa y atribución visibles.
- Open-Meteo real respondió con 24 horas en el peer y por composición local. PDF de demostración con advertencia y equipo.
- Ronda 2. Pasaron los seis tests locales y los controles de red y repositorio del borrador D. Chromium probó el GPX con vista previa y con el módulo A servido en memoria desde su revisión pública, el rechazo y la aprobación, los errores visibles, las respuestas de modelo simuladas y la descarga. Axe no detectó infracciones en las vistas iniciales ni en la ampliada probada.
- La primera simulación de corte del CDN no interceptó la URL. Con interceptación HTTPS verificada, se mostró el error de Leaflet, el perfil siguió visible y el texto de la tarjeta llegó a la API de voz simulada.
- Sin despliegue ni inferencia de pago. Versiones públicas de ejemplo pendientes de sustituir. El informe de entrega y las capturas quedan fuera del repositorio.

## Enmienda C · QA de mattm2 · fix1

Sobre dda05c9, solo apps/salida y apps/weather-peer. Aceptación en esta ronda del PR 4
en borrador, con el límite Medium+ y cuatro rondas del contrato original. Distinguir
ausencia y cero en GPX, conservar tramos, resolver un punto sin NaN, validar esquemas y
argumentos antes de actuar, admitir alias de agentes, comprobar las 24 fechas, fijar el
punto consultado, acotar la ventana al día informado y recuperar el foco del consentimiento.
Referencia verificada con `nice node --test apps/salida/*.test.js` (6/6) y `nice npm test`
(0 en la base). Repetir, probar Chromium a 1280 y 390, integrar A y B en una copia
temporal y verificar diff, sumas y gitleaks. Sin tocar otras ramas ni desplegar.

- A 30db560 y B a84d03a integrados en una copia temporal. D 8af8875 aporta las pruebas
  de contratos, redes y repositorio. Pasaron 74/74 en conjunto, incluidas las 15 de C.
- Chromium probó el GPX real de dos tramos, alturas ausentes y cero, un solo punto,
  la vista previa sin A, el alias lector, los tres cierres del diálogo y la edición
  en vuelo. El Worker procesó chat y visión con Gemini simulado. La tarjeta omitió
  la ventana 03:00–04:00 con datos desde las 20:00. Los rechazos cortaron las consultas.
- Las capturas revelaron que la guía de la cumbre coincidía con un corte. Se quitó
  para perfiles discontinuos y se separaron las áreas. Leaflet mostró dos subtrazados.
  Evidencias en /tmp/ks-C-shots/ e informe de la revisión en /tmp/ks-C-fix1.md.

## Enmienda C · segunda QA de msimatt · fix2

Sobre dee3ab4, conservar el contrato original y limitar los cambios propios a apps/**.
Integrar main por merge y probar B en un worktree temporal. Rechazar el informe entero
si se descarta la ventana o si algún texto infringe la regla de contenido. Verificar
pantalla, voz, TXT, pronóstico conservado y destino exclusivo de la clave personal.
Sin A, rechazar GPX con valores no decimales. En el peer, conservar el foco al enviar
con Enter y al cambiar de campo, con éxito y error. Repetir `npm test`, `node --test
apps/salida/*.test.js`, `node apps/salida/browser-check.cjs` con B, capturas a 1280 y
390 px, sumas, diff y Gitleaks. Entregar SHA y PR 4 en borrador, sin publicar los sitios.

- Referencia de C 15/15. Merge normal de main 26a8ff4 sin conflictos. La suite raíz
  pasó de 0 a 25 pruebas. Chromium pasó la regresión previa con B 7e7bff1.
- Las dos regresiones de Node fallaron sobre la versión previa por falta de rechazo.
  La nueva tarjeta conserva el resumen determinístico, sin publicar texto del modelo
  descartado. La descarga real coincidió con la cadena enviada a la voz simulada.
- Se actualizó B durante la prueba. Repetida la integración con 54537f7 y sus reglas
  para distinguir expresiones de salud, clima y terreno. BYOK rechazó los cinco
  campos ensayados, sin enviar la clave de prueba a otros orígenes ni incluir la foto.
- Chromium rechazó GPX con hexadecimal, exponente, fracción fuera de rango y altura
  binaria. Conservó el punto anterior. En el peer, Enter conservó el foco visible
  durante y después del éxito o error, incluso al cambiar de campo. Sin doble envío.
- Node 17/17 en C, 25/25 en la raíz, 244/244 entre A, B y C. Chromium y axe a 1280 y
  390 px sin infracciones detectadas en las vistas probadas. Open-Meteo real entregó
  24 horas al peer en una comprobación adicional. Capturas en /tmp/ks-C-shots/
  e informe por SHA en /tmp/ks-C-fix2.md. Sin inferencia de pago ni despliegue.

## Enmienda C · tercera QA de msimatt · fix3

Matt, PR 4 en borrador, sobre 93642f1. Sigue el contrato original de cuatro rondas
y bloqueo Medium+. Cambios propios solo en apps/**. Integrar main e40b7f1 y validar
los cinco campos de texto frente a la ventana verificada, incluso con horas nulas.
Cubrir formatos de 12 y 24 horas, rangos, datos meteorológicos y vocabulario prohibido.
Comprobar “Solo clima”, 24 filas, voz y TXT con Worker y BYOK, más controles válidos.
Repetir `npm test`, `node --test apps/salida/*.test.js`, `node apps/salida/browser-check.cjs`,
capturas, sumas, diff y Gitleaks. Entrega por SHA sin desplegar ni cambiar main.

- Merge normal 6a00017 sin conflictos. Referencia con A y B de main, 227/227 en
  la raíz y 17/17 en Salida.
- Las nuevas pruebas reprodujeron ambos hallazgos en Node. Chromium aceptó la
  propuesta con horas nulas antes del cambio. Ahora se comprueba el texto antes
  de reemplazar la tarjeta común a pantalla, impresión, voz y TXT.
- Con la serie UTC del 01/01/2027 desde las 20:00, chat y visión de B y BYOK
  descartaron 03:00–04:00 tanto con horas nulas como con 20:00–22:00. Quedaron
  “Solo clima”, 24 filas y un TXT idéntico al texto de voz simulada. El control
  sin propuesta horaria pasó. También se rechazó la frase prohibida de QA.
- El filtro ampliado se aplica en Salida a las tres vías. Es de mejor esfuerzo.
  Los patrones admiten cantidades con unidades y expresiones meteorológicas.
  No se modificó el Worker.
- Node pasó 20/20 en Salida, 227/227 en la raíz y 247/247 en conjunto.
  Chromium pasó la demo sin conexión y la integración con respuestas simuladas.
  Axe no detectó infracciones en las vistas revisadas a 1280 y 390 px. El peer
  también recibió 24 filas en la consulta adicional a Open-Meteo. Capturas en
  /tmp/ks-C-shots/ e informe por SHA en /tmp/ks-C-fix3.md.
- La verificación adicional con D 0f3d782 en una copia temporal marcó el título
  de una prueba. Se corrigió el título y se repitió el control de terminología.
