import { test } from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import {
  budget,
  execute,
  forecast,
  hourly,
  loadNetwork,
  peerBase,
  point,
  readAction,
  validate,
} from "./js/runtime.js";
import { briefing, coveredWindow, demo, routerURL, validateBriefing } from "./js/model.js";

const read = (path) => readFileSync(new URL(path, import.meta.url), "utf8");
const json = (path) => JSON.parse(read(path));
const manifest = json("agent-manifest.json");
const weather = json("../weather-peer/agent-manifest.json").networks[0];
const peer = peerBase(json("links.json").networks.kuntur_salida.clima, manifest);
const graph = json("../weather-peer/kuntur_weather_peer.network.json");
const net = { nodes: validate(graph, weather), front: weather.front_man, limit: graph.max_steps };
const at = { lat: -31.9, lon: -64.9, ele: 2700 };
const values = Array.from({ length: 24 }, (_, i) => i);
const data = {
  timezone: "UTC",
  elevation: 2700,
  hourly: {
    time: values.map((h) => "2027-01-01T" + String(h).padStart(2, "0") + ":00"),
    cape: values,
    wind_gusts_10m: values,
    precipitation: values,
    temperature_2m: values,
  },
};

test("both static roots serve the same runtime, valid graphs and public JSON", () => {
  assert.equal(read("js/runtime.js"), read("../weather-peer/runtime.js"));
  validate(json("kuntur_salida.network.json"), manifest.networks[0]);
  for (const dir of ["", "../weather-peer/"]) {
    assert.match(read(dir + "_headers"), /\/\*\.json\n +Access-Control-Allow-Origin: \*/);
    assert.equal(json(dir + "links.json").version, 1);
  }
});

test("origin, exact name and manifest location are mandatory", async () => {
  assert.throws(() => peerBase("https://other.example/kuntur_weather_peer", manifest), /denegado/);
  assert.throws(() => peerBase(new URL("other", peer), manifest), /Nombre/);
  assert.throws(() => routerURL(peer.href, peer));
  assert.throws(() => routerURL("http://router.example", peer));
  for (const entry of [
    { ...weather, name: "other" },
    { ...weather, hocon: "https://other.example/file" },
  ]) {
    const run = { json: async () => ({ networks: [entry] }) };
    await assert.rejects(loadNetwork(run, peer, weather.name));
  }
});

test("reject duplicate, missing, cyclic, executable and out-of-budget graphs", () => {
  for (const mutate of [
    (g) => (g.tools[1].name = g.tools[0].name),
    (g) => (g.tools[0].tools = ["missing"]),
    (g) => (g.tools[1].tools = ["pronostico"]),
    (g) => (g.tools[1].code = "unsupported"),
    (g) => (g.max_steps = 900),
    (g) => (g.tools[1].function.parameters.required = []),
  ]) {
    const copy = structuredClone(graph);
    mutate(copy);
    assert.throws(() => validate(copy, weather));
  }
});

test("the network runs both agents and only sends point data to Open-Meteo", async () => {
  let url;
  const run = budget();
  run.json = async (target) => {
    url = target;
    return data;
  };
  const result = await forecast(run, net, { ...at, sly_data: { note: "private" } });
  assert.equal(url.origin, "https://api.open-meteo.com");
  assert.equal(url.searchParams.get("elevation"), "2700");
  assert.ok(!url.href.includes("private"));
  assert.deepEqual(point({ ...at, extra: 1 }), at);
  assert.equal(result.hours.length, 24);
  assert.deepEqual(
    [result.peakCape, result.peakRain, result.peakGust, result.minTemp, result.maxTemp],
    [23, 23, 23, 0, 23],
  );
  assert.throws(() => point({ ...at, lon: 181 }));
  assert.throws(() => hourly({ ...data, hourly: { ...data.hourly, cape: [null] } }));
  await assert.rejects(execute(run, { ...net, limit: 1 }, at, {}), /Presupuesto/);
  await assert.rejects(execute(run, net, at, {}), /registrada/);
});

test("per-request call and fetch limits", async () => {
  const run = budget();
  for (let i = 0; i < 10; i++) {
    run.step();
    await run.json("data:application/json,{}");
  }
  assert.throws(() => run.step(), /presupuesto/);
  await assert.rejects(run.json("data:application/json,{}"), /presupuesto/);
});

test("section B vision, chat and browser provider use separate payloads", async () => {
  const reply = {
    ...demo,
    reasons: ["Ráfagas"],
    safeWindow: { start: null, turnaround: null },
    readAloud: "Prueba",
  };
  const base = "https://router.example/api/v1";
  let sent;
  const run = {
    json: async (url, { headers, body }) => {
      sent = { url, headers, body: JSON.parse(body) };
      return url.endsWith("/vision") ? reply : { choices: [{ message: { content: JSON.stringify(reply) } }] };
    },
  };
  const photo = { mimeType: "image/jpeg", data: "example" };
  await briefing(run, { base }, "test", {}, photo);
  assert.equal(sent.url, base + "/vision");
  assert.deepEqual(sent.body.images, [photo]);
  assert.equal(sent.headers.Authorization, undefined);
  await briefing(run, { base }, "test", {});
  assert.equal(sent.url, base + "/chat/completions");
  assert.equal(sent.headers.Authorization, undefined);
  const credential = crypto.randomUUID();
  await briefing(run, { base, credential, model: "test" }, "test", {}, photo);
  assert.equal(sent.headers.Authorization, "Bearer " + credential);
  assert.ok(!JSON.stringify(sent.body).includes(credential));
  assert.equal(sent.body.images, undefined);
  for (const decision of ["go", "no-go", "caution"]) validateBriefing({ ...reply, decision });
  assert.throws(() => validateBriefing({ ...reply, safeWindow: { start: "29:00" } }));
});

test("invalid and incompatible schemas stop both agents before any action", async () => {
  for (const index of [0, 1]) {
    for (const change of [
      (s) => (s.type = "invalid_type"),
      (s) => (s.properties.ele.type = "invalid_type"),
      (s) => (s.properties.ele.type = "string"),
      (s) => (s.properties.other = { type: "invalid_type" }),
      (s) => (s.properties.lon.minimum = "0"),
      (s) => (s.required = ["lat", "lon", "lon"]),
      (s) => (s.additionalProperties = "false"),
      (s) => (s.anyOf = []),
      (s) => (s.properties.ele.maximum = 100),
      (s) => (s.properties.lat.enum = [0]),
      (s) => {
        delete s.properties.ele;
        s.additionalProperties = false;
      },
    ]) {
      const copy = structuredClone(graph);
      change(copy.tools[index].function.parameters);
      let reads = 0;
      const run = budget();
      run.json = async () => {
        reads++;
        return [{ networks: [weather] }, copy, data][reads - 1];
      };
      await assert.rejects(async () => {
        const network = await loadNetwork(run, peer, weather.name);
        await forecast(run, network, at);
      }, /esquema/i);
      assert.equal(reads, 2);
    }
  }
});

test("preflight checks sibling and registered action schemas before dispatch", async () => {
  const local = json("kuntur_salida.network.json");
  const entry = manifest.networks[0];
  local.tools[0].tools.reverse();
  const network = { nodes: validate(local, entry), front: entry.front_man, limit: local.max_steps };
  let calls = 0;
  const actions = {
    clima: readAction("clima", "Clima", () => calls++),
    website_perfil: readAction("website_perfil", "Perfil", () => calls++),
  };
  actions.website_perfil.schema.properties.lon.minimum = 0;
  await assert.rejects(execute(budget(), network, at, actions), /esquema/);
  delete actions.website_perfil.schema.properties.lon.minimum;
  local.tools[1].function.parameters.properties.ele.minimum = 3000;
  await assert.rejects(execute(budget(), network, at, actions), /esquema/);
  assert.equal(calls, 0);
});

test("the graph resolves aliases, including the front and local action reference", async () => {
  const copy = structuredClone(graph);
  const [front, reader, action] = copy.tools;
  front.name = copy.metadata.front_man = "reporte";
  front.tools = [(reader.name = "lector")];
  reader.tools = [(action.name = "medir")];
  copy.tools.reverse();
  const run = budget();
  const responses = [{ networks: [{ ...weather, front_man: "reporte" }] }, copy, data];
  run.json = async () => responses.shift();
  const network = await loadNetwork(run, peer, weather.name);
  assert.equal((await forecast(run, network, at)).peakCape, 23);
  action.toolbox = "website_unknown";
  assert.throws(() => validate(copy, { ...weather, front_man: "reporte" }));
});

test("Open-Meteo distinguishes a missing elevation and a measured zero", async () => {
  for (const ele of [null, undefined, 0]) {
    const run = budget();
    let params;
    run.json = async (url) => {
      params = url.searchParams;
      return data;
    };
    await forecast(run, net, { ...at, ele });
    assert.equal(params.get("elevation"), ele == null ? null : "0");
  }
});

function times(start) {
  return values.map((i) => new Date(Date.parse(start) + i * 3600000).toISOString().slice(0, 16));
}

test("24 consecutive local hours across midnight, leap days and year boundaries", () => {
  for (const start of ["2028-02-28T20:00Z", "2027-12-31T20:00Z"]) {
    const time = times(start);
    assert.equal(hourly({ ...data, hourly: { ...data.hourly, time } }).length, 24);
  }
  for (const invalid of [
    "2027-99-55T33:99",
    "2027-02-29T01:00",
    "2027-01-01T24:00",
    "2027-01-01T01:60",
    "2027-01-01T00:00",
    "2027-01-01T02:00",
    "2026-12-31T23:00",
  ]) {
    const copy = structuredClone(data);
    copy.hourly.time[1] = invalid;
    assert.throws(() => hourly(copy));
  }
  const impossible = structuredClone(data);
  impossible.hourly.time = data.hourly.time.map((t) => t.replace("01-01", "02-30"));
  assert.throws(() => hourly(impossible));
});

test("a window needs an unambiguous date and coverage by the forecast", () => {
  const hours = times("2027-01-01T20:00Z").map((time) => ({ time }));
  const report = {
    ...demo,
    summary: "Salida del 2027-01-01.",
    safeWindow: { start: "20:00", turnaround: "22:30" },
  };
  assert.deepEqual(coveredWindow(report, hours), report.safeWindow);
  for (const change of [
    { summary: "Sin fecha." },
    { summary: "2027-01-01 o 2027-01-02" },
    { summary: "2027-01-02" },
    { decision: "no-go" },
    { safeWindow: { start: "03:00", turnaround: "04:00" } },
    { safeWindow: { start: "22:00", turnaround: "01:00" } },
    { safeWindow: { start: "19:59", turnaround: "21:00" } },
  ])
    assert.deepEqual(coveredWindow({ ...report, ...change }, hours), { start: null, turnaround: null });
  assert.equal(coveredWindow(report, hours.slice(0, 3)).start, null);
});

const sample = {
  ...demo,
  summary: "2027-01-01. Mediciones de presión atmosférica en Villa Dolores.",
  reasons: ["Depresión barométrica", "Depresión poco profunda del terreno", "Ocho horas de insolación"],
  safeWindow: { start: "20:00", turnaround: "22:00" },
  readAloud: "Hay ráfagas en la cima.",
};

function personalBriefing(changes) {
  const content = JSON.stringify({ ...sample, ...changes });
  const run = { json: async () => ({ choices: [{ message: { content } }] }) };
  const router = { base: "https://provider.example", credential: crypto.randomUUID(), model: "test" };
  const hours = times("2027-01-01T20:00Z").map((time) => ({ time }));
  return briefing(run, router, "test", { clima: { hours } });
}

test("reject the entire briefing when a proposed window cannot be kept", async () => {
  const safeWindow = { start: "03:00", turnaround: "04:00" };
  const recommendation = "2027-01-01. Ventana segura de 03:00 a 04:00.";
  for (const patch of [
    { safeWindow, summary: recommendation },
    { safeWindow, reasons: [recommendation] },
    { safeWindow, readAloud: recommendation },
    { safeWindow: { start: "20:00", turnaround: null } },
    { safeWindow: { start: null, turnaround: "22:00" } },
    { summary: "Sin fecha" },
    { decision: "no-go" },
  ])
    await assert.rejects(personalBriefing(patch), /ventana/i);
  const none = { start: null, turnaround: null };
  assert.deepEqual((await personalBriefing({ safeWindow: none })).safeWindow, none);
  assert.deepEqual(await personalBriefing({}), sample);
});

test("every time in every field requires matching, covered endpoints", async () => {
  const none = { start: null, turnaround: null };
  for (const safeWindow of [none, sample.safeWindow]) {
    for (const patch of [
      { summary: "2027-01-01. Ventana segura de 03:00 a 04:00." },
      { reasons: ["Ráfagas", "Partir a las 3:00."] },
      { hazards: ["Tormentas a las 3 am."] },
      { gearChecklist: ["Linterna", "Preparar de 3 a 4"] },
      { readAloud: "Entre las 3 y las 4 de la mañana." },
      { summary: "2027-01-01. Entre 3 y 4." },
      { reasons: ["Salida 3 a. m."] },
      { summary: "2027-01-01. Salir a las 3." },
      { hazards: ["Ventana 03–04 h"] },
      { readAloud: "Salir 3 h" },
      { gearChecklist: ["Mapa", "Partida ３：００"] },
      { reasons: ["Lluvia", "Entre 3 am y 4 am"] },
      { readAloud: "Entre las tres y las cuatro de la mañana." },
      { summary: "2027-01-01. De tres a cuatro." },
    ])
      await assert.rejects(personalBriefing({ safeWindow, ...patch }), /ventana/i);
  }
  for (const readAloud of [
    "Salir a las 20:00. Volver a las 22:00. Alternativa 21:00.",
    "Salida a las 22:00.",
    "Volver a las 20:00.",
    "De 20 a 21",
    "Entre 22 y 20",
    "22:00–20:00",
    "De 20:00 a 22:01",
    "2027-01-02 a las 20:00",
    "Salir a las 8 AM",
    "20:60",
    "03:00–04:00",
  ])
    await assert.rejects(personalBriefing({ readAloud }), /ventana/i);
  await assert.rejects(
    personalBriefing({ safeWindow: none, readAloud: "Hay una ventana segura." }),
    /ventana/i,
  );
});

test("clock times in text are rejected even when they match; dates, weather quantities and durations are allowed", async () => {
  for (const readAloud of [
    "Entre las ocho y las diez de la noche.",
    "De 20:00 a 22:00",
    "Entre las 20 y las 22",
    "8 pm a 10 p. m.",
    "De 8 a 10 pm",
    "Salida 20:00, retorno a las 22.",
    "20:00–22:00",
    "20 h a 22 h",
  ])
    await assert.rejects(personalBriefing({ readAloud }), /ventana/i, readAloud);
  assert.equal(
    (await personalBriefing({ departure_time: "20:00", return_time: "22:00", readAloud: "Salir temprano." }))
      .departure_time,
    "20:00",
  );
  const safeWindow = { start: null, turnaround: null };
  const reasons = [
    "Sin ventana segura. Pronóstico de 24 h.",
    "Ventana segura: sin definir. Lluvia de 0,3 a 0,8 mm.",
    "No se pudo definir una ventana segura. Entre 3 y 4 horas de insolación.",
    "Lluvia durante 3 h y ráfagas en las próximas 6 horas.",
    "De 3 a 4 mm y entre 8 y 12 °C.",
    "Ráfagas de 20 a 30 km/h. Presión atmosférica de 1013 hPa.",
    "Alta presión, depresión barométrica y descenso de la presión en Villa Dolores.",
  ];
  assert.deepEqual((await personalBriefing({ safeWindow, reasons })).reasons, reasons);
});

test("reject prohibited vocabulary in isolation", async () => {
  for (const readAloud of [
    "El paciente presenta hipertensión arterial.",
    "Pacientes",
    "HIPERTENSIÓN",
    "Diabetes",
    "Presión arterial",
    "GLUCEMIA",
    "Glucosa en sangre",
    "Síntomas",
    "Enfermedades",
    "Medicación",
    "Hipotensión",
    "Hypertension",
    "Patient",
    "Blood glucose",
  ])
    await assert.rejects(personalBriefing({ readAloud }), /contenido/i);
});

test("screen all personal provider text, preserving weather and place names", async () => {
  for (const patch of [
    { summary: "Diagnóstico médico de prueba 2027-01-01. Esguince." },
    { reasons: ["Niebla", "Riesgo para la SALUD"] },
    { hazards: ["Ráfagas", "Hypothermia"] },
    { gearChecklist: ["Campera", "Ibuprofeno"] },
    { readAloud: "MÉ\u200bDICO" },
    { readAloud: "Mental health advice" },
    { reasons: ["Riesgo de insolación"] },
    { readAloud: "Kinesiología" },
    { hazards: ["Tendinitis"] },
    { gearChecklist: ["MRI"] },
    { summary: "2027-01-01. Villa Dolores con dolores de cabeza." },
    { reasons: ["Depresión del terreno y depresión clínica"] },
  ])
    await assert.rejects(personalBriefing(patch), /contenido/i);
  await assert.rejects(personalBriefing({ other: "extra" }));
  await assert.rejects(personalBriefing({ safeWindow: { ...sample.safeWindow, extra: true } }));
  assert.deepEqual(await personalBriefing({}), sample);
});
