import { test } from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { budget, execute, forecast, hourly, loadNetwork, peerBase, point, validate } from "./js/runtime.js";
import { briefing, demo, routerURL, validateBriefing } from "./js/model.js";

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
  const reply = { ...demo, readAloud: "Prueba" };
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
