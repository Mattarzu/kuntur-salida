# Kuntur Weather & Storm Peer

Raíz estática independiente. Abrí el sitio por HTTP local o HTTPS y usá **Consultar 24 h**.
Los cálculos se ejecutan en el navegador con datos de [Open-Meteo](https://open-meteo.com/en/docs).
No se necesita una clave. Si faltan valores, se indica el error en lugar de completar con ceros.

La URL de red de ejemplo es `https://kuntur-weather-peer.pages.dev/kuntur_weather_peer`.
Reemplazá su origen en la configuración de Salida al desplegar. El nombre identifica
una entrada del manifiesto. El navegador que llama descarga el manifiesto y su red
resuelta después de pedir permiso. Debe registrar una acción local de lectura
`website_open_meteo` para obtener la serie horaria. No debe importar JS desde el peer.
Este sitio no compone otras redes, por eso tiene enlaces vacíos y política cerrada.

Ver [ejecución, privacidad y prueba local en dos orígenes](../salida/README.md).
