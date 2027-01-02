import { budget, loadNetwork, forecast, renderForecast } from "./runtime.js";

const status = document.querySelector("#status");
const output = document.querySelector("#data");
const form = document.querySelector("form");
const button = form.querySelector("button");
form.onsubmit = async (event) => {
  event.preventDefault();
  if (button.hasAttribute("aria-disabled")) return;
  const { lat, lon, ele } = form.elements;
  const point = {
    lat: lat.valueAsNumber,
    lon: lon.valueAsNumber,
    ele: ele.value ? ele.valueAsNumber : null,
  };
  const run = budget();
  button.setAttribute("aria-disabled", "true");
  status.textContent = "Consultando Open-Meteo…";
  output.replaceChildren();
  try {
    const graph = await loadNetwork(run, new URL(".", location.href), "kuntur_weather_peer");
    const data = await forecast(run, graph, point);
    renderForecast(output, data);
    status.textContent =
      "Pronóstico de " +
      data.hours[0].time.replace("T", " ") +
      " para " +
      point.lat +
      "°, " +
      point.lon +
      "°" +
      (point.ele == null ? " · Altura automática" : " · " + point.ele + " m");
  } catch (error) {
    status.textContent =
      error instanceof TypeError
        ? "No se pudo consultar la red."
        : error.name === "TimeoutError"
          ? "Tiempo de espera agotado."
          : error.message;
  } finally {
    button.removeAttribute("aria-disabled");
  }
};

// En la vista previa del monorepo, Salida es la carpeta hermana. En un origen
// propio del peer, ../salida/ cae dentro de este sitio: usar la URL prevista.
const back = document.querySelector("a.back");
if (back && !/(?:^|\/)(?:apps\/)?weather-peer(?:\/|$)/.test(location.pathname)) {
  back.href = back.dataset.standalone;
}
