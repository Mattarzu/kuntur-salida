// Runtime de solo lectura. Las dos publicaciones sirven una copia local idéntica.
// El grafo elige dependencias, nunca código, destinos de red ni credenciales.
const weather = "kuntur_weather_peer";
const graphs = {
  kuntur_salida: {
    front: "planificar",
    action: "website_perfil",
    agents: { planificar: ["terreno", "clima"], terreno: ["website_perfil"] },
  },
  kuntur_weather_peer: {
    front: "pronostico",
    action: "website_open_meteo",
    agents: { pronostico: ["observador"], observador: ["website_open_meteo"] },
  },
};

function check(ok, message = "Red de agentes inválida.") {
  if (!ok) throw new Error(message);
}

export function budget(signal) {
  const timeout = AbortSignal.timeout(45000);
  let requests = 10,
    calls = 10;
  return {
    signal: signal ? AbortSignal.any([signal, timeout]) : timeout,
    step() {
      check(--calls >= 0, "Se superó el presupuesto de agentes.");
    },
    async json(url, options = {}) {
      check(--requests >= 0, "Se superó el presupuesto de consultas.");
      const response = await fetch(url, {
        ...options,
        signal: this.signal,
        credentials: "omit",
        redirect: "error",
        referrerPolicy: "no-referrer",
      });
      if (response.status === 429) {
        const retry = response.headers.get("Retry-After");
        throw new Error(
          "Límite de consultas." + (retry ? " Reintento permitido en " + retry + "." : " Probá más tarde."),
        );
      }
      check(response.ok, "Consulta fallida (HTTP " + response.status + ").");
      const text = await response.text();
      check(text.length <= 200000, "Respuesta demasiado extensa.");
      try {
        return JSON.parse(text);
      } catch {
        throw new Error("Se esperaba una respuesta JSON.");
      }
    },
  };
}

export function validate(network, entry) {
  const { name, front_man } = entry;
  const graph = graphs[name];
  check(
    Object.hasOwn(graphs, name) &&
      network.metadata?.name === name &&
      network.metadata.front_man === front_man &&
      front_man === graph.front &&
      network.metadata.description &&
      Array.isArray(network.tools) &&
      network.tools.length === 3,
  );
  check(Object.keys(network).every((k) => ["metadata", "tools", "max_steps", "link_slots"].includes(k)));
  const expected = graph.agents;
  const nodes = new Map(network.tools.map((node) => [node.name, node]));
  check(nodes.size === network.tools.length);
  const visiting = new Set();
  function visit(id) {
    check(!visiting.has(id), "Ciclo en la red de agentes.");
    const node = nodes.get(id);
    check(node);
    if (node.toolbox) {
      check(id === graph.action && node.toolbox === id && Object.keys(node).length === 2);
      return;
    }
    const schema = node.function?.parameters;
    check(
      Object.hasOwn(expected, id) &&
        typeof node.instructions === "string" &&
        node.instructions.trim() &&
        typeof node.function?.description === "string" &&
        schema?.type === "object" &&
        Array.isArray(schema.required) &&
        ["lat", "lon"].every(
          (k) => schema.properties?.[k]?.type === "number" && schema.required?.includes(k),
        ) &&
        Object.keys(node).every((k) => ["name", "function", "instructions", "tools"].includes(k)) &&
        Array.isArray(node.tools),
    );
    check(node.tools.length === expected[id].length && schema.required.length === 2);
    visiting.add(id);
    for (const ref of node.tools) {
      if (ref === "clima" && name === "kuntur_salida") continue;
      visit(ref);
    }
    visiting.delete(id);
    check(JSON.stringify(node.tools) === JSON.stringify(expected[id]));
  }
  visit(front_man);
  check(
    Number.isInteger(network.max_steps) && network.max_steps >= 3 && network.max_steps <= 10,
    "Presupuesto de la red inválido.",
  );
  return nodes;
}

export async function loadNetwork(run, base, name) {
  const manifest = await run.json(new URL("agent-manifest.json", base));
  const entries = manifest.networks?.filter((e) => e.name === name);
  check(entries?.length === 1 && typeof entries[0].hocon === "string", "No se publicó la red solicitada.");
  const url = new URL(entries[0].hocon, base);
  check(url.origin === base.origin && !url.username && !url.password, "Origen de la red denegado.");
  const network = await run.json(url);
  const nodes = validate(network, entries[0]);
  return { nodes, manifest, front: entries[0].front_man, limit: network.max_steps };
}

export function peerBase(link, policy) {
  const url = new URL(link);
  check(url.pathname.split("/").at(-1) === weather && !url.search && !url.hash, "Nombre de red incorrecto.");
  check(
    (url.protocol === "https:" ||
      (url.protocol === "http:" && ["localhost", "127.0.0.1"].includes(url.hostname))) &&
      !url.username &&
      !url.password &&
      policy.allowed_peers.includes(url.origin) &&
      policy.peer_policy.mode === "closed" &&
      !policy.peer_policy.deny_origins.includes(url.origin),
    "Origen del peer denegado.",
  );
  return new URL(".", url);
}

export function point({ lat, lon, ele }) {
  check(
    Number.isFinite(lat) &&
      Math.abs(lat) <= 90 &&
      Number.isFinite(lon) &&
      Math.abs(lon) <= 180 &&
      (ele == null || Number.isFinite(ele)),
    "Punto geográfico inválido.",
  );
  return ele == null ? { lat, lon } : { lat, lon, ele };
}

export async function execute(run, graph, input, handlers) {
  const args = point(input);
  let left = graph.limit;
  async function invoke(id) {
    run.step();
    check(--left >= 0, "Presupuesto de agentes agotado.");
    const agent = graph.nodes.get(id);
    if (agent?.toolbox || id === "clima") {
      const action = handlers[id];
      check(action?.effect === "read" && action.name === id, "Acción no registrada.");
      return action.handler(point(args));
    }
    const results = {};
    for (const ref of agent.tools) results[ref] = await invoke(ref);
    return handlers[id](results, agent.instructions);
  }
  return invoke(graph.front);
}

export function readAction(name, purpose, handler) {
  return {
    name,
    purpose,
    handler,
    effect: "read",
    schema: {
      type: "object",
      properties: {
        lat: { type: "number", minimum: -90, maximum: 90 },
        lon: { type: "number", minimum: -180, maximum: 180 },
        ele: { type: "number" },
      },
      required: ["lat", "lon"],
    },
  };
}

export function hourly(data) {
  const { hourly: h, timezone, elevation } = data;
  check(
    typeof timezone === "string" &&
      Number.isFinite(elevation) &&
      Array.isArray(h?.time) &&
      h.time.length === 24,
    "Pronóstico incompleto.",
  );
  return h.time.map((time, i) => {
    const nums = [h.cape?.[i], h.wind_gusts_10m?.[i], h.precipitation?.[i], h.temperature_2m?.[i]];
    check(/^\d{4}-\d\d-\d\dT\d\d:\d\d$/.test(time) && nums.every(Number.isFinite), "Faltan datos horarios.");
    const [capeJkg, gustKmh, rainMm, tempC] = nums;
    return { time, capeJkg, gustKmh, rainMm, tempC };
  });
}

export async function forecast(run, graph, input) {
  return execute(run, graph, input, {
    website_open_meteo: readAction("website_open_meteo", "Pronóstico para un punto", ({ lat, lon, ele }) => {
      const url = new URL("https://api.open-meteo.com/v1/forecast");
      url.search = new URLSearchParams({
        latitude: lat,
        longitude: lon,
        timezone: "auto",
        forecast_hours: 24,
        hourly: "cape,wind_gusts_10m,precipitation,temperature_2m",
      });
      if (ele != null) url.searchParams.set("elevation", ele);
      return run.json(url);
    }),
    observador: ({ website_open_meteo: data }) => ({
      hours: hourly(data),
      timezone: data.timezone,
      elevation: data.elevation,
    }),
    pronostico: ({ observador: data }) => {
      const values = (key) => data.hours.map((h) => h[key]);
      const max = (key) => Math.max(...values(key));
      return {
        ...data,
        peakCape: max("capeJkg"),
        peakGust: max("gustKmh"),
        peakRain: max("rainMm"),
        minTemp: Math.min(...values("tempC")),
        maxTemp: max("tempC"),
      };
    },
  });
}

export function renderForecast(container, data) {
  const summary = document.createElement("p");
  summary.textContent =
    data.timezone +
    " · " +
    data.elevation +
    " m · " +
    data.minTemp +
    " a " +
    data.maxTemp +
    " °C. Máximos de las próximas 24 h: CAPE " +
    data.peakCape +
    " J/kg, ráfagas " +
    data.peakGust +
    " km/h y lluvia " +
    data.peakRain +
    " mm en una hora.";
  const details = document.createElement("details");
  const label = document.createElement("summary");
  label.textContent = "Ver las 24 horas";
  const table = document.createElement("table");
  container.tabIndex = 0;
  container.setAttribute("role", "region");
  container.setAttribute("aria-label", "Pronóstico horario");
  const head = table.createTHead().insertRow();
  for (const title of ["Hora local", "CAPE (J/kg)", "Ráfaga (km/h)", "Precip. (mm)", "Temp. (°C)"]) {
    const cell = document.createElement("th");
    cell.scope = "col";
    cell.textContent = title;
    head.append(cell);
  }
  const body = table.createTBody();
  for (const h of data.hours) {
    const row = body.insertRow();
    for (const value of [h.time.slice(5).replace("T", " "), h.capeJkg, h.gustKmh, h.rainMm, h.tempC])
      row.insertCell().textContent = value;
  }
  details.append(label, table);
  container.replaceChildren(summary, details);
}
