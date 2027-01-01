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
