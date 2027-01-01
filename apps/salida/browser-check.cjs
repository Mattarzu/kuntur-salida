// Prueba de integración local. Requiere A, B, Chromium y playwright-core.
// Ambos sitios se sirven desde disco. Ninguna petición sale a Internet.
const { readFileSync } = require("node:fs");
const { join } = require("node:path");
const assert = require("node:assert/strict");
const { chromium } = require("playwright-core");

const site = "https://salida.example";
const peer = "https://kuntur-weather-peer.pages.dev";
const proxy = "https://worker.example";
const headers = { "Access-Control-Allow-Origin": "*" };
const values = Array.from({ length: 24 }, (_, i) => i);
const time = values.map((i) => new Date(Date.UTC(2027, 0, 1, 20 + i)).toISOString().slice(0, 16));
const weather = {
  timezone: "UTC",
  elevation: 430,
  hourly: { time, cape: values, wind_gusts_10m: values, precipitation: values, temperature_2m: values },
};

async function check(page) {
  const { default: worker } = await import("../../workers/gemini-proxy/index.js");
  const { demo } = await import("./js/model.js");
  const errors = [],
    queries = [],
    prompts = [],
    endpoints = [];
  let fault,
    hold,
    peerReads = 0;
  page.setDefaultTimeout(5000);
  page.on("pageerror", (err) => errors.push(err.message));

  // Ejecutar el Worker de B, sustituyendo sólo la respuesta de Gemini.
  global.fetch = async (_, options) => {
    const request = JSON.parse(options.body);
    prompts.push(request.contents[0].parts[0].text);
    const text = JSON.stringify({
      ...demo,
      summary: "Salida del 2027-01-01",
      readAloud: "Prueba",
      safeWindow: { start: "03:00", turnaround: "04:00" },
    });
    return Response.json({ candidates: [{ content: { parts: [{ text }] } }] });
  };
  await page.route("**/*", async (route) => {
    const req = route.request();
    const { origin, pathname, searchParams } = new URL(req.url());
    if (origin === proxy) {
      const response = await worker.fetch(
        new Request(req.url(), {
          method: req.method(),
          headers: req.headers(),
          body: req.postData(),
        }),
        { ALLOWED_ORIGINS: site, GEMINI_API_KEY: crypto.randomUUID() },
      );
      endpoints.push([pathname, response.status]);
      return route.fulfill({
        status: response.status,
        headers: Object.fromEntries(response.headers),
        body: await response.text(),
      });
    }
    if (origin === "https://api.open-meteo.com") {
      queries.push(searchParams);
      const json = structuredClone(weather);
      if (fault === "time") json.hourly.time.fill("2027-99-55T33:99");
      return route.fulfill({ headers, json });
    }
    if (![site, peer].includes(origin)) return route.abort();
    const root = origin === peer ? "apps/weather-peer" : "apps/salida";
    const path = join(
      pathname.startsWith("/packages/") ? "." : root,
      pathname === "/" ? "index.html" : pathname,
    );
    if (fault === "local" && origin === site && pathname.endsWith(".network.json")) {
      const json = JSON.parse(readFileSync(path));
      json.tools[0].function.parameters.properties.lat.type = "invalid_type";
      return route.fulfill({ json });
    }
    if (origin === peer && pathname.endsWith(".json")) {
      peerReads++;
      await hold;
      const json = JSON.parse(readFileSync(path));
      if (json.tools) {
        json.tools[1].name = "lector";
        json.tools[0].tools = ["lector"];
        if (fault === "schema") json.tools[1].function.parameters.properties.ele.type = "string";
      }
      return route.fulfill({ headers, json });
    }
    return route.fulfill({ path });
  });
  await page.addInitScript((proxyBase) => {
    window.KUNTUR_CONFIG = { proxyBase };
  }, proxy);
  await page.goto(site);
  const text = (id) => page.textContent("#" + id);
  const upload = async (xml, name) => {
    await page.setInputFiles("#gpx", {
      name: "test.gpx",
      mimeType: "application/gpx+xml",
      buffer: Buffer.from(xml),
    });
    await page.waitForFunction((name) => document.querySelector("#trail").textContent === name, name);
  };
  const consent = async (answer) => {
    await page.focus("#ask");
    await page.keyboard.press("Enter");
    await page.waitForSelector("#consent[open]");
    if (answer === "Escape") await page.keyboard.press(answer);
    else await page.click("#" + answer);
    await page.waitForSelector("#ask:focus:not([aria-disabled])");
  };
  await consent("Escape");
  await consent("deny");
  assert.equal(peerReads, 0);
  fault = "local";
  await page.click("#ask");
  await page.waitForSelector("#ask:not([aria-disabled])");
  assert.match(await text("status"), /esquema/i);
  assert.equal(peerReads, 0);
  fault = "schema";
  await consent("allow");
  assert.match(await text("status"), /esquema/i);
  assert.equal(queries.length, 0);
  fault = "time";
  await consent("allow");
  assert.match(await text("status"), /horari/);
  assert.equal(prompts.length, 0);
  fault = null;
  console.log("PASS foco y consentimiento, rechazo de esquema y serie horaria");

  await upload(readFileSync("fixtures/gpx/multi-segment.gpx"), "Two short recordings");
  for (const selector of ['path[fill="none"]', "path[fill-opacity]"]) {
    const d = await page.getAttribute("#plot " + selector, "d");
    assert.equal(d.match(/M/g).length, 2);
  }
  const track = (name, heights) =>
    "<gpx><trk><name>" +
    name +
    "</name><trkseg>" +
    heights
      .map(
        (h, i) =>
          '<trkpt lon="0" lat="0.00' + i + '">' + (h === null ? "" : "<ele>" + h + "</ele>") + "</trkpt>",
      )
      .join("") +
    "</trkseg></trk></gpx>";
  await upload(track("Uno", [15]), "Uno");
  assert.match(await text("plot"), /dos puntos/);
  assert.equal(await page.locator("#plot svg").count(), 0);
  await upload(track("Sin alturas", [null, null]), "Sin alturas");
  assert.doesNotMatch(await text("location"), /0 m/);
  assert.match(await text("plot"), /Sin elevaciones/);
  assert.doesNotMatch(await text("stats"), /\+0|NaN/);
  await consent("allow");
  assert.equal(await text("status"), "Informe actualizado.");
  assert.equal(queries.at(-1).has("elevation"), false);
  const terrain = () => JSON.parse(prompts.at(-1).split("\n").at(-1)).terreno;
  assert.deepEqual(Object.keys(terrain()).sort(), ["distanceKm", "incompleteElevation"]);
  assert.equal(await text("window"), "Sin definir");
  assert.equal(await text("turn"), "—");
  await upload(track("Cero", [0, 12]), "Cero");
  await page.setInputFiles("#photo", "apps/salida/sierras.webp");
  await page.waitForSelector("#attachment:not([hidden])");
  await consent("allow");
  assert.equal(await text("status"), "Informe actualizado.");
  assert.equal(queries.at(-1).get("elevation"), "0");
  assert.equal(terrain().minElevationM, 0);
  assert.deepEqual(endpoints, [
    ["/api/v1/chat/completions", 200],
    ["/api/v1/vision", 200],
  ]);
  console.log("PASS A y B, dos tramos, punto único, alturas, alias, ventana, chat y visión");

  await page.evaluate(() => {
    window.KUNTUR_CONFIG.trailsUrl = "/missing.js";
  });
  await page.route(site + "/missing.js", (route) => route.fulfill({ status: 404 }));
  await upload(readFileSync("fixtures/gpx/multi-segment.gpx"), "Two short recordings");
  assert.match(await text("caption"), /previa/);
  assert.equal((await page.getAttribute('#plot path[fill="none"]', "d")).match(/M/g).length, 2);
  console.log("PASS vista previa sin A");

  await page.goto(peer);
  let resume;
  hold = new Promise((resolve) => {
    resume = resolve;
  });
  await page.fill("[name=ele]", "0");
  await page.click("form button");
  for (const field of ["lat", "lon", "ele"]) await page.fill("[name=" + field + "]", "42");
  resume();
  await page.waitForSelector("#data p");
  assert.match(await text("status"), /-31\.9833°, -64\.9333° · 0 m/);
  const params = queries.at(-1);
  assert.deepEqual(
    ["latitude", "longitude", "elevation"].map((key) => params.get(key)),
    ["-31.9833", "-64.9333", "0"],
  );
  assert.deepEqual(errors, []);
  console.log("PASS edición en vuelo del peer");
}

(async () => {
  const browser = await chromium.launch({ executablePath: process.env.CHROMIUM || "/usr/bin/chromium" });
  const original = global.fetch;
  try {
    await check(await browser.newPage());
  } finally {
    global.fetch = original;
    await browser.close();
  }
})();
