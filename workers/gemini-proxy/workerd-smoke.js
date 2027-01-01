// Optional integration check. All outbound requests end at the in-process stub.
import assert from "node:assert/strict"
import { readFileSync } from "node:fs"
import { createRequire } from "node:module"
import { fileURLToPath } from "node:url"
import { disclaimer } from "./schema.js"

const { Miniflare, Response, convertV4MiniflareOptions } = createRequire(import.meta.url)("miniflare")
const config = readFileSync(new URL("./wrangler.toml", import.meta.url), "utf8")
const compatibilityDate = config.match(/^compatibility_date\s*=\s*"([\d-]+)"/m)[1]
const key = crypto.randomUUID()
const briefing = {
  decision: "caution", summary: "Se esperan ráfagas en Villa Dolores.",
  reasons: ["Se prevé una depresión barométrica sobre Córdoba.", "Agua en la depresión del terreno."],
  safeWindow: { start: null, turnaround: null }, hazards: ["Agua en una depresión poco profunda del terreno."],
  gearChecklist: ["Jacket"], readAloud: "Se prevén ocho horas de insolación en Villa Dolores.", disclaimer
}
const requests = []
let redirect = false
let blockedText
const options = {
  cf: false,
  modulesRoot: fileURLToPath(new URL(".", import.meta.url)),
  modules: ["index.js", "chat.js", "schema.js"].map(name => ({
    type: "ESModule", path: fileURLToPath(new URL(name, import.meta.url))
  })),
  compatibilityDate,
  bindings: { GEMINI_API_KEY: key },
  async outboundService(request) {
    requests.push({ host: new URL(request.url).hostname, keyed: request.headers.get("x-goog-api-key") === key })
    if (redirect) return Response.redirect("https://other.invalid/", 307)
    const { generationConfig } = await request.json()
    const text = blockedText ?? (generationConfig.responseJsonSchema ? JSON.stringify(briefing) : "Fog")
    return Response.json({ candidates: [{ content: { parts: [{ text }] } }] })
  }
}
const mf = new Miniflare(convertV4MiniflareOptions ? convertV4MiniflareOptions(options) : options)

const chat = { messages: [{ role: "user", content: "Weather?" }] }
const vision = { prompt: "Weather?", images: [] }
async function post(route, body, expected) {
  const count = requests.length
  const res = await mf.dispatchFetch("https://proxy.example/api/v1/" + route, {
    method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify(body)
  })
  const scenario = redirect ? "redirect" : blockedText ? "blocked" : "success"
  console.log(compatibilityDate, route, scenario, res.status, "upstream calls", requests.length - count)
  assert.equal(res.status, expected)
  assert.match(res.headers.get("Content-Type"), /^application\/json/)
  assert.deepEqual(requests.slice(count), [{ host: "generativelanguage.googleapis.com", keyed: true }])
  assert.equal(res.headers.get("Location"), null)
  return res.json()
}

try {
  const data = await post("chat/completions", chat, 200)
  assert.equal(data.choices[0].message.content, "Fog")
  assert.deepEqual(await post("vision", vision, 200), briefing)
  const clinical = "Recomiendo fisioterapia para el esguince."
  const schema = { type: "object", properties: { sky: { type: "string" } }, required: ["sky"] }
  for (const [route, body, text] of [
    ["chat/completions", chat, clinical],
    ["chat/completions", { ...chat, stream: true }, clinical],
    ["chat/completions", { ...chat, response_format: { type: "json_object" } }, JSON.stringify({ answer: clinical })],
    ["vision", vision, JSON.stringify({ ...briefing, readAloud: clinical })],
    ["vision", { ...vision, schema }, JSON.stringify({ sky: clinical })],
    ["vision", vision, JSON.stringify({ ...briefing, readAloud: "Recomiendo kinesiología para la tendinitis." })],
    ["chat/completions", { ...chat, stream: true }, "I recommend an MRI for the torn ligament."],
    ["vision", vision, JSON.stringify({ ...briefing, readAloud: briefing.readAloud + " Tratamiento médico." })]
  ]) {
    blockedText = text
    assert.deepEqual(await post(route, body, 502), {
      error: { code: "upstream_failure", message: "No valid model response." }
    })
  }
  blockedText = undefined
  redirect = true
  for (const [route, body] of [["chat/completions", chat], ["vision", vision]]) {
    assert.equal((await post(route, body, 502)).error.code, "upstream_failure")
  }
} finally {
  await mf.dispose()
}
