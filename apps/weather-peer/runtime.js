// Runtime de solo lectura. Las dos publicaciones sirven una copia local idéntica.
// El grafo elige dependencias, nunca código, destinos de red ni credenciales.
const weather = "kuntur_weather_peer";
const capabilities = {
  kuntur_salida: "website_perfil",
  kuntur_weather_peer: "website_open_meteo",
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
          "Límite de consultas." +
            (/^\d{1,8}$/.test(retry) ? " Reintentá en " + retry + " s." : " Probá más tarde."),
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

// Subconjunto cerrado de JSON Schema para puntos geográficos. No ignorar
// restricciones desconocidas: un argumento podría violarlas sin advertencia.
function validatePointSchema(schema, args) {
  const valid = (ok) => check(ok, "Esquema de punto inválido o incompatible.");
  const record = (v) => v !== null && typeof v === "object" && !Array.isArray(v);
  function keywords(node, allowed) {
    valid(
      record(node) &&
        Object.keys(node).every(
          (key) =>
            allowed.includes(key) ||
            (["description", "title"].includes(key) && typeof node[key] === "string"),
        ),
    );
  }
  keywords(schema, ["type", "properties", "required", "additionalProperties"]);
  const { properties, required, additionalProperties } = schema;
  valid(schema.type === "object" && record(properties));
  valid(additionalProperties === undefined || typeof additionalProperties === "boolean");
  valid(
    Array.isArray(required) &&
      required.length === 2 &&
      ["lat", "lon"].every((key) => required.includes(key) && Object.hasOwn(properties, key)),
  );
  for (const [name, rule] of Object.entries(properties)) {
    valid(["lat", "lon", "ele"].includes(name));
    keywords(rule, ["type", "minimum", "maximum", "enum"]);
    valid(rule.type === "number");
    for (const bound of ["minimum", "maximum"]) {
      if (Object.hasOwn(rule, bound)) valid(Number.isFinite(rule[bound]));
    }
    const { minimum = -Infinity, maximum = Infinity, enum: choices } = rule;
    valid(minimum <= maximum);
    if (choices !== undefined) {
      valid(
        Array.isArray(choices) &&
          choices.length &&
          choices.every(Number.isFinite) &&
          new Set(choices).size === choices.length,
      );
    }
    if (args && Object.hasOwn(args, name)) {
      const value = args[name];
      check(
        Number.isFinite(value) &&
          value >= minimum &&
          value <= maximum &&
          (!choices || choices.includes(value)),
        "El punto no cumple el esquema de la red.",
      );
    }
  }
  if (args && additionalProperties === false) {
    check(
      Object.keys(args).every((key) => Object.hasOwn(properties, key)),
      "El punto no cumple el esquema de la red.",
    );
  }
}

export function validate(network, entry, input) {
  const { name, front_man } = entry;
  const args = input == null ? undefined : point(input);
  const action = capabilities[name];
  const linked = name === "kuntur_salida";
  const label = (v) => typeof v === "string" && v.trim();
  check(
    Object.hasOwn(capabilities, name) &&
      network?.metadata?.name === name &&
      network.metadata.front_man === front_man &&
      label(network.metadata.description) &&
      Array.isArray(network.tools) &&
      network.tools.length === 3 &&
      network.tools.every((node) => label(node?.name) && (!linked || node.name !== "clima")),
  );
  check(Object.keys(network).every((k) => ["metadata", "tools", "max_steps", "link_slots"].includes(k)));
  check(
    linked
      ? network.link_slots?.clima && Object.keys(network.link_slots).length === 1
      : !network.link_slots || !Object.keys(network.link_slots).length,
  );
  const nodes = new Map(network.tools.map((node) => [node.name, node]));
  check(nodes.size === network.tools.length);
  const visiting = new Set();
  function visit(id, depth) {
    check(!visiting.has(id), "Ciclo en la red de agentes.");
    const node = nodes.get(id);
    check(node);
    if (depth === 2) {
      check(node.toolbox === action && Object.keys(node).length === 2);
      return;
    }
    check(
      label(node.instructions) &&
        label(node.function?.description) &&
        Object.keys(node).every((k) => ["name", "function", "instructions", "tools"].includes(k)) &&
        Array.isArray(node.tools),
    );
    validatePointSchema(node.function.parameters, args);
    // Frente → agente interno → acción registrada. Sólo el frente local
    // tiene además el enlace autorizado al peer. Los nombres son del grafo.
    const refs = node.tools.filter((ref) => !linked || ref !== "clima");
    check(refs.length === 1 && node.tools.length === (linked && depth === 0 ? 2 : 1));
    visiting.add(id);
    visit(refs[0], depth + 1);
    visiting.delete(id);
  }
  visit(front_man, 0);
  check(
    Number.isInteger(network.max_steps) && network.max_steps >= (linked ? 4 : 3) && network.max_steps <= 10,
    "Presupuesto de la red inválido.",
  );
  return nodes;
}

export async function loadNetwork(run, base, name, input) {
  const manifest = await run.json(new URL("agent-manifest.json", base));
  const entries = manifest.networks?.filter((e) => e.name === name);
  check(entries?.length === 1 && typeof entries[0].hocon === "string", "No se publicó la red solicitada.");
  const url = new URL(entries[0].hocon, base);
  check(url.origin === base.origin && !url.username && !url.password, "Origen de la red denegado.");
  const network = await run.json(url);
  const nodes = validate(network, entries[0], input);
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
  check(graph.limit >= graph.nodes.size, "Presupuesto de agentes agotado.");
  // Verificar todos los contratos antes de la primera acción, incluso si
  // el enlace figura antes que el agente interno en la lista de herramientas.
  const actions = new Map();
  for (const node of graph.nodes.values()) {
    if (node.toolbox) actions.set(node.name, node.toolbox);
    else {
      validatePointSchema(node.function.parameters, args);
      if (node.tools.includes("clima") && !graph.nodes.has("clima")) actions.set("clima", "clima");
    }
  }
  for (const name of actions.values()) {
    const action = handlers[name];
    check(
      action?.effect === "read" && action.name === name && typeof action.handler === "function",
      "Acción no registrada.",
    );
    validatePointSchema(action.schema, args);
  }
  let left = graph.limit;
  async function invoke(id) {
    run.step();
    check(--left >= 0, "Presupuesto de agentes agotado.");
    if (actions.has(id)) return handlers[actions.get(id)].handler({ ...args });
    const node = graph.nodes.get(id);
    const results = {};
    for (const ref of node.tools) {
      const key = actions.get(ref) ?? "reader";
      results[key] = await invoke(ref);
    }
    const handler = id === graph.front ? handlers.front : handlers.reader;
    return handler(results, node.instructions);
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
  const { hourly: h, timezone, elevation } = data ?? {};
  const series = ["time", "cape", "wind_gusts_10m", "precipitation", "temperature_2m"];
  check(
    typeof timezone === "string" &&
      timezone.trim() &&
      Number.isFinite(elevation) &&
      series.every((key) => Array.isArray(h?.[key]) && h[key].length === 24),
    "Pronóstico incompleto.",
  );
  let previous;
  return Array.from(h.time, (time, i) => {
    const nums = [h.cape[i], h.wind_gusts_10m[i], h.precipitation[i], h.temperature_2m[i]];
    check(
      typeof time === "string" && /^\d{4}-\d\d-\d\dT\d\d:\d\d$/.test(time) && nums.every(Number.isFinite),
      "Datos horarios inválidos.",
    );
    // Open-Meteo entrega horas civiles sin offset. Comparar el calendario
    // sin que intervenga el huso horario del dispositivo.
    const stamp = Date.parse(time + "Z");
    check(
      Number.isFinite(stamp) &&
        new Date(stamp).toISOString().startsWith(time) &&
        (!i || stamp - previous === 3600000),
      "Serie horaria inválida o discontinua.",
    );
    previous = stamp;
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
    reader: ({ website_open_meteo: data }) => ({
      hours: hourly(data),
      timezone: data.timezone,
      elevation: data.elevation,
    }),
    front: ({ reader: data }) => {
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
  return summary.textContent;
}
