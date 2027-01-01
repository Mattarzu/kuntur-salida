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
