import { loadProfile, terrain } from "./trails-adapter.js";
import { presets, draw, drawMap } from "./route.js";
import { budget, loadNetwork, peerBase, execute, readAction, forecast, renderForecast } from "./runtime.js";
import { demo, briefing, routerURL } from "./model.js";

const $ = (id) => document.getElementById(id);
const put = (id, text) => {
  $(id).textContent = text;
};
const config = window.KUNTUR_CONFIG;
const site = new URL(".", location.href);
let route, photo, personal, peer, local, request;
const pointLabel = (r) => r.lat.toFixed(4) + "°, " + r.lon.toFixed(4) + "°";
const router = () =>
  personal ||
  (config.proxyBase
    ? {
        base: routerURL(config.proxyBase, peer) + "/api/v1",
        model: local.manifest.llm_router.model,
      }
    : null);

function error(err) {
  if (err.name === "AbortError") return;
  put(
    "status",
    err.name === "TimeoutError"
      ? "Tiempo de espera agotado."
      : err instanceof TypeError
        ? "No se pudo consultar la red. Revisá la conexión y los orígenes configurados."
        : err.message,
  );
}

function stop() {
  if ($("read").getAttribute("aria-pressed") === "true") speechSynthesis.cancel();
  $("read").setAttribute("aria-pressed", "false");
}

function updateProgress() {
  put("progress", $("gear").querySelectorAll(":checked").length + " / " + $("gear").children.length);
}
$("gear").onchange = updateProgress;

function report(b = demo, zone = "") {
  stop();
  const example = b === demo;
  const [label, path] = {
    weather: ["Solo clima", "M4 24a20 20 0 1 0 40 0 20 20 0 1 0-40 0M24 22v12m0-21v1"],
    caution: ["Precaución", "M24 4 46 43H2ZM24 17v11m0 7v.5"],
    go: ["Go", "M4 24a20 20 0 1 0 40 0 20 20 0 1 0-40 0m10 0 7 7 13-14"],
    "no-go": ["No salir", "M4 24a20 20 0 1 0 40 0 20 20 0 1 0-40 0m6-14 28 28"],
  }[b.decision];
  put("cardTrail", route.name + " · " + pointLabel(route));
  put("mode", example ? "Modo demo" : b.decision === "weather" ? "24 h" : personal ? "BYOK" : "Gemini");
  put("verdict", label);
  $("signal").setAttribute("d", path);
  put("summary", b.summary);
  const { start, turnaround } = b.safeWindow;
  const usable = b.decision !== "no-go" && start && turnaround && start < turnaround;
  put("window", usable ? start + " – " + turnaround : "Sin definir");
  put("turn", usable ? turnaround : "—");
  put("zone", example ? "Ejemplo simulado · No usar para planificar." : zone);
  $("reasons").replaceChildren(
    ...[...b.reasons, ...b.hazards].map((reason) => {
      const li = document.createElement("li");
      li.textContent = reason;
      return li;
    }),
  );
  $("gearTitle").hidden = !b.gearChecklist.length;
  $("gear").replaceChildren(
    ...b.gearChecklist.map((item) => {
      const label = document.createElement("label"),
        box = document.createElement("input");
      box.type = "checkbox";
      label.append(box, item);
      return label;
    }),
  );
  updateProgress();
  put("disclaimer", "Solo informativo. Verificá el pronóstico oficial y consultá a referentes locales.");
}

function cardText() {
  const gear = Array.from(
    $("gear").children,
    (l) => (l.firstChild.checked ? "[x] " : "[ ] ") + l.textContent,
  );
  return [
    "Kuntur Salida",
    ...["cardTrail", "mode", "zone", "verdict", "summary"].map((id) => $(id).textContent),
    "Ventana segura: " + $("window").textContent,
    "Retorno límite: " + $("turn").textContent,
    ...Array.from($("reasons").children, (li) => li.textContent),
    ...(gear.length ? ["Equipo"] : []),
    ...gear,
    $("disclaimer").textContent,
  ].join("\n");
}
$("print").onclick = () => window.print();
$("download").onclick = () => {
  const a = document.createElement("a");
  a.href = URL.createObjectURL(new Blob([cardText()], { type: "text/plain;charset=utf-8" }));
  a.download = "kuntur-salida.txt";
  a.click();
  setTimeout(() => URL.revokeObjectURL(a.href), 1000);
};
$("read").onclick = () => {
  if (!window.speechSynthesis) return put("status", "Este navegador no admite lectura en voz alta.");
  if ($("read").getAttribute("aria-pressed") === "true") return stop();
  const utterance = new SpeechSynthesisUtterance(cardText());
  utterance.lang = "es-AR";
  utterance.onend = () => $("read").setAttribute("aria-pressed", "false");
  utterance.onerror = (event) => {
    utterance.onend();
    if (!["canceled", "interrupted"].includes(event.error))
      put("status", "No se pudo iniciar la lectura. Revisá las voces disponibles.");
  };
  $("read").setAttribute("aria-pressed", "true");
  speechSynthesis.speak(utterance);
};

function resetReport() {
  $("consent").close();
  request?.abort();
  $("ask").removeAttribute("aria-disabled");
  put("status", "");
  $("forecast").replaceChildren();
  $("forecast").removeAttribute("tabindex");
  $("forecast").removeAttribute("role");
  $("forecast").removeAttribute("aria-label");
  report();
}
function view(map) {
  $("profileTab").setAttribute("aria-pressed", !map);
  $("mapTab").setAttribute("aria-pressed", map);
  $("plot").hidden = map;
  $("mapView").hidden = !map;
  if (map) drawMap($("map"), $("mapStatus"), route);
  else draw($("plot"), route);
}
$("profileTab").onclick = () => view(false);
$("mapTab").onclick = () => view(true);
function choose(r) {
  route = r;
  resetReport();
  put("notice", "");
  put("trail", r.name);
  $("trail").classList.toggle("long", r.name.length > 12);
  $("choose").setAttribute("aria-label", "Elegir sendero: " + r.name);
  put("place", r.preset ? "Sierras de Córdoba · Argentina" : r.points ? "Archivo GPX" : "Coordenadas");
  put("location", (r.ele != null ? Math.round(r.ele) + " m s. n. m.   ·   " : "") + pointLabel(r));
  $("presets")
    .querySelectorAll("button")
    .forEach((b, i) => b.setAttribute("aria-current", presets[i] === r));
  $("stats").replaceChildren();
  if (r.distanceKm) {
    const hours =
      r.hours ||
      (r.estimatedHours && r.estimatedHours.low.toFixed(1) + "–" + r.estimatedHours.high.toFixed(1));
    for (const [title, value, unit] of [
      ["Distancia", +r.distanceKm.toFixed(2), "km"],
      ["Desnivel", r.ascentM == null ? "—" : "+" + Math.round(r.ascentM), r.ascentM == null ? "" : "m"],
      ["Duración", hours || "—", hours ? "h" : ""],
    ]) {
      const group = document.createElement("div"),
        dt = document.createElement("dt"),
        dd = document.createElement("dd"),
        small = document.createElement("span");
      dt.textContent = title;
      small.textContent = unit;
      dd.append(String(value).replaceAll(".", ","), " ", small);
      group.append(dt, dd);
      $("stats").append(group);
    }
  }
  put(
    "caption",
    r.preset
      ? "Perfil y métricas de ejemplo. Cargá un GPX para ver tu recorrido."
      : r.preview
        ? "Vista previa sin parser de distancias. Eje horizontal por punto. Inicio marcado en el mapa."
        : r.points
          ? ["Inicio marcado en el mapa.", ...r.warnings].join(" ")
          : "Se consultará el clima para este punto.",
  );
  $("picker").close();
  view(!r.points && !r.preset);
}

for (const r of presets) {
  const b = document.createElement("button");
  b.textContent = r.name;
  b.onclick = () => choose(r);
  $("presets").append(b);
}
$("choose").onclick = () => $("picker").showModal();
$("coords").onsubmit = (e) => {
  e.preventDefault();
  const { lat, lon } = e.target.elements;
  choose({ name: "Mi punto", lat: lat.valueAsNumber, lon: lon.valueAsNumber });
};
$("access").onclick = () => {
  $("access").setAttribute("aria-pressed", document.documentElement.classList.toggle("large"));
  if (!$("plot").hidden) draw($("plot"), route);
};
document.querySelectorAll("[data-close]").forEach((b) => (b.onclick = () => b.closest("dialog").close()));
choose(presets[0]);
new ResizeObserver(() => {
  if (!$("plot").hidden) draw($("plot"), route);
}).observe($("plot"));

$("upload").onclick = () => $("gpx").click();
$("gpx").onchange = async (e) => {
  const file = e.target.files[0];
  if (!file) return;
  e.target.value = "";
  if (file.size > 8 * 1024 * 1024) return put("notice", "El GPX supera los 8 MiB.");
  try {
    const profile = await loadProfile(await file.text());
    const { lat, lon, ele } = profile.points[0];
    choose({
      ...profile,
      name: profile.name?.slice(0, 60) || "Mi GPX",
      lat,
      lon,
      ele: Number.isFinite(ele) ? ele : null,
    });
  } catch {
    put("notice", "No se pudo leer el GPX. Revisá el formato y las coordenadas.");
  }
};

$("photoButton").onclick = () => $("photo").click();
$("photo").onchange = async (e) => {
  const file = e.target.files[0];
  if (!file) return;
  e.target.value = "";
  put("notice", "");
  if (!["image/jpeg", "image/png", "image/webp"].includes(file.type) || file.size > 4 * 1024 * 1024) {
    return put("notice", "Elegí una foto JPEG, PNG o WebP de hasta 4 MiB.");
  }
  try {
    const img = await createImageBitmap(file);
    const canvas = document.createElement("canvas");
    const scale = Math.min(1, 1600 / Math.max(img.width, img.height));
    canvas.width = Math.max(1, Math.round(img.width * scale));
    canvas.height = Math.max(1, Math.round(img.height * scale));
    canvas.getContext("2d").drawImage(img, 0, 0, canvas.width, canvas.height);
    img.close();
    const src = canvas.toDataURL("image/jpeg", 0.85);
    photo = { mimeType: "image/jpeg", data: src.split(",")[1] };
    $("preview").src = src;
    $("attachment").hidden = false;
    put("photoInfo", "Foto local · Solo Gemini puede analizarla con tu permiso.");
    resetReport();
  } catch {
    put("notice", "No se pudo abrir la foto.");
  }
};
$("remove").onclick = () => {
  photo = null;
  $("preview").removeAttribute("src");
  $("attachment").hidden = true;
  resetReport();
  $("photoButton").focus();
};

async function networks() {
  const run = budget();
  local = await loadNetwork(run, site, "kuntur_salida", route);
  const links = await run.json(new URL("links.json", site));
  peer = peerBase(links.networks.kuntur_salida.clima, local.manifest);
}

$("settings").onclick = () => {
  put(
    "active",
    personal
      ? "Modelo activo: " + personal.model + " · " + new URL(personal.base).origin
      : config.proxyBase
        ? "Proxy de Gemini configurado."
        : "Sin proxy · Modo demo.",
  );
  put("modelError", "");
  $("models").showModal();
};
$("models").onclose = () => $("byok").reset();
$("byok").onsubmit = async (e) => {
  e.preventDefault();
  const fields = e.target.elements;
  try {
    await networks();
    if (!$("models").open) return;
    const model = fields.model.value.trim(),
      credential = $("credential").value.trim();
    if (!model || !credential) throw new Error("Falta el modelo o la clave.");
    personal = { base: routerURL(fields.base.value, peer), model, credential };
    $("models").close();
    resetReport();
    put("status", "BYOK activo. Consultá el clima para generar un informe.");
  } catch (err) {
    put("modelError", err.message);
  }
};
$("clear").onclick = () => {
  personal = null;
  $("models").close();
  resetReport();
  put("status", "Configuración personal borrada.");
};
// El botón sigue en el orden de foco durante la consulta. Un botón
// disabled perdería el foco al cerrar el diálogo y al empezar el fetch.
$("consent").onclose = () => $("ask").focus();
$("ask").onclick = async () => {
  if ($("ask").hasAttribute("aria-disabled")) return;
  $("ask").setAttribute("aria-disabled", "true");
  try {
    await networks();
    if (document.querySelector("dialog[open]")) return;
    const model = router();
    if (model && new URL(model.base).origin === peer.origin)
      throw new Error("El modelo no puede usar el origen del peer.");
    put("origin", peer.origin);
    put("target", pointLabel(route) + (route.ele != null ? " a " + route.ele + " m" : ""));
    put(
      "modelInfo",
      model
        ? "El pronóstico y las métricas disponibles se enviarán a " +
            new URL(model.base).origin +
            (photo && !personal ? " junto con tu foto." : " sin foto.")
        : "Sin modelo configurado. El clima se actualiza y el informe sigue en modo demo.",
    );
    $("consent").showModal();
  } catch (err) {
    error(err);
  } finally {
    $("ask").removeAttribute("aria-disabled");
  }
};
$("deny").addEventListener("click", () => put("status", "Permiso denegado. No se contactó al peer."));
$("allow").onclick = async () => {
  $("consent").close();
  resetReport();
  const controller = (request = new AbortController());
  const run = budget(controller.signal);
  const model = router();
  $("ask").setAttribute("aria-disabled", "true");
  put("status", "Consultando el clima…");
  try {
    const result = await execute(run, local, route, {
      website_perfil: readAction("website_perfil", "Métricas del recorrido", () => terrain(route)),
      reader: ({ website_perfil }) => website_perfil,
      clima: readAction("clima", "Serie horaria", async (point) => {
        const graph = await loadNetwork(run, peer, "kuntur_weather_peer");
        return forecast(run, graph, point);
      }),
      front: async ({ reader, clima }, instructions) => {
        if (controller.signal.aborted) return;
        const summary = renderForecast($("forecast"), clima);
        if (!model) return;
        const zone = clima.hours[0].time.slice(0, 10) + " · " + clima.timezone;
        // Dejar una tarjeta útil incluso si falla el modelo. Voz y TXT usan esta misma vista.
        report(
          {
            decision: "weather",
            summary,
            safeWindow: { start: null, turnaround: null },
            reasons: ["El pronóstico por sí solo no determina si conviene salir."],
            hazards: [],
            gearChecklist: [],
          },
          zone,
        );
        put("status", "Generando informe…");
        const b = await briefing(run, model, instructions, { terreno: reader, clima }, photo);
        return { b, zone };
      },
    });
    if (controller.signal.aborted) return;
    if (result) report(result.b, result.zone);
    put(
      "status",
      result
        ? "Informe actualizado."
        : "Pronóstico actualizado. El informe sigue siendo un ejemplo simulado.",
    );
  } catch (err) {
    if (!controller.signal.aborted) error(err);
  } finally {
    if (!controller.signal.aborted) $("ask").removeAttribute("aria-disabled");
  }
};
