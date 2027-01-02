import { readFileSync } from "node:fs"
import { hasHealthContent } from "../../apps/salida/js/content.js"
import { hasRepeatedIntake as clientRepeated } from "../../apps/salida/js/intake.js"
import { hasRepeatedIntake as workerRepeated } from "./intake.js"
import { output as workerOutput, briefing as workerBriefing } from "./schema.js"
import { test, beforeEach, afterEach } from "node:test"
import assert from "node:assert/strict"
import worker from "./index.js"
import { createRouter } from "../../packages/oaw-gemini-edge-router/index.js"

const origin = "https://main.example"
const base = "https://proxy.example/api/v1"
const key = "mock-" + crypto.randomUUID()
const env = { GEMINI_API_KEY: key, ALLOWED_ORIGINS: origin + ", https://peer.example" }
const chat = "/chat/completions"
const messages = [{ role: "user", content: "Describe the route." }]
const vision = { prompt: "Describe the route.", images: [] }
const result = {
  decision: "caution", summary: "Clouds", reasons: ["Limited visibility"],
  safeWindow: { start: "08:10", turnaround: "14:00" }, hazards: [], gearChecklist: [],
  readAloud: "Clouds along the route.", disclaimer: "Informational only. Check official forecasts and local advice."
}
const schema = {
  type: "object", properties: { cloud: { type: "boolean" } }, required: ["cloud"], additionalProperties: false
}
const reply = (...parts) => Response.json({ candidates: [{ finishReason: "STOP", content: { parts } }] })
let ip = 0
let calls
let answer
const original = globalThis.fetch
beforeEach(() => {
  ip++
  calls = []
  answer = () => reply({ text: "OK" })
  globalThis.fetch = async (url, init) => {
    calls.push({ url, ...init, body: JSON.parse(init.body) })
    return answer()
  }
})
afterEach(() => { globalThis.fetch = original })

async function send(path, body, options = {}) {
  const request = new Request(base + path, {
    method: options.method ?? (body === undefined ? "GET" : "POST"),
    headers: {
      Origin: origin, "Content-Type": "application/json", "CF-Connecting-IP": "192.0.2." + ip,
      ...options.headers
    },
    body: typeof body === "string" ? body : JSON.stringify(body)
  })
  const response = await worker.fetch(request, options.env ?? env)
  assert.equal(response.status, options.status ?? 200)
  const raw = await response.text()
  assert.ok(!raw.includes(key) && !JSON.stringify([...response.headers]).includes(key))
  assert.equal(response.headers.get("Cache-Control"), "no-store")
  const data = raw && !options.sse ? JSON.parse(raw) : raw
  if (!response.ok) {
    assert.deepEqual(Object.keys(data), ["error"])
    assert.deepEqual(Object.keys(data.error).sort(), ["code", "message"])
    assert.equal(typeof data.error.code, "string")
    assert.equal(typeof data.error.message, "string")
  }
  return { data, headers: response.headers }
}

test("health, route and method never need a secret", async () => {
  const { data } = await send("/health", undefined, { env: { ALLOWED_ORIGINS: origin } })
  assert.deepEqual(data, { ok: true })
  await send("/health", {}, { status: 405 })
  await send("/unknown", undefined, { status: 404 })
  await send(chat, undefined, { status: 405 })
  await send(chat, { messages }, { env: { ALLOWED_ORIGINS: origin }, status: 503 })
  assert.equal(calls.length, 0)
})

test("exact CORS allowlist, OPTIONS and denied preflights", async () => {
  const headers = {
    Origin: "https://peer.example", "Access-Control-Request-Method": "POST",
    "Access-Control-Request-Headers": "content-type"
  }
  const pre = await send(chat, undefined, { method: "OPTIONS", headers, status: 204 })
  assert.equal(pre.data, "")
  assert.equal(pre.headers.get("Access-Control-Allow-Origin"), headers.Origin)
  assert.match(pre.headers.get("Access-Control-Allow-Methods"), /POST/)
  assert.equal(pre.headers.get("Vary"), "Origin")
  for (const bad of ["null", origin + ".invalid", "http://main.example"]) {
    const res = await send(chat, { messages }, { headers: { Origin: bad }, status: 403 })
    assert.ok(!res.headers.has("Access-Control-Allow-Origin"))
  }
  await send(chat, undefined, { method: "OPTIONS", status: 403,
    headers: { ...headers, "Access-Control-Request-Headers": "authorization" } })
  await send("/health", undefined, { method: "OPTIONS", headers, status: 403 })
  assert.equal(calls.length, 0)
})

test("OpenAI messages map to REST without forwarding any client headers", async () => {
  answer = () => reply({ thought: true, text: "hidden" }, { text: "Trail " }, { text: "overview" })
  const { data, headers } = await send(chat, {
    model: "other", max_tokens: 500, temperature: 0, messages: [
      { role: "system", content: "Use English" }, ...messages, { role: "assistant", content: "Hi" }, ...messages
    ]
  }, { headers: { Authorization: "ignored" } })
  assert.equal(headers.get("Access-Control-Allow-Origin"), origin)
  assert.deepEqual(data.choices[0].message, { role: "assistant", content: "Trail overview" })
  assert.equal(data.object, "chat.completion")
  const [call] = calls
  assert.equal(call.url, "https://generativelanguage.googleapis.com/v1beta/models/gemini-3.5-flash-lite:generateContent")
  assert.equal(call.method, "POST")
  assert.equal(call.redirect, "manual")
  assert.equal(call.headers["x-goog-api-key"], key)
  assert.ok(!new Headers(call.headers).has("Authorization"))
  assert.ok(!JSON.stringify(call.body).includes(key))
  assert.deepEqual(call.body.contents.map(c => c.role), ["user", "model", "user"])
  assert.deepEqual(call.body.generationConfig, { maxOutputTokens: 500, temperature: 0 })
  const instruction = JSON.stringify(call.body.systemInstruction)
  assert.match(instruction, /Never provide medical/)
  assert.match(instruction, /official forecasts/)
  assert.match(instruction, /Use English/)
})

test("upstream 3xx never return a redirect, its body or its headers", async () => {
  for (const status of [300, 301, 302, 303, 304, 307, 308, 399]) {
    answer = () => new Response(status === 304 ? null : key, {
      status, headers: { Location: "https://other.invalid/" }
    })
    const { headers, data } = await send(chat, { messages }, { status: 502 })
    assert.equal(calls.at(-1).redirect, "manual")
    assert.equal(headers.has("Location"), false)
    assert.equal(data.error.code, "upstream_failure")
  }
})

test("Open Agentic Web buffered SSE, function call and signed result round trip", async () => {
  const tools = [{ type: "function", function: { name: "sky", parameters: schema } }]
  answer = () => reply({ functionCall: { name: "sky", args: { cloud: true } }, thoughtSignature: "YQ==" })
  const res = await send(chat, { messages, tools, stream: true, tool_choice: "auto" }, { sse: true })
  assert.match(res.headers.get("Content-Type"), /^text\/event-stream/)
  assert.ok(res.data.endsWith("\n\ndata: [DONE]\n\n"))
  const choice = JSON.parse(res.data.split("\n")[0].slice(6)).choices[0]
  assert.equal(choice.finish_reason, "tool_calls")
  const [{ index, ...call }] = choice.delta.tool_calls
  assert.equal(index, 0)
  assert.match(call.id, /^call_/)
  assert.equal(call.function.arguments, '{"cloud":true}')
  assert.deepEqual(calls[0].body.tools[0].functionDeclarations[0].parametersJsonSchema, schema)
  answer = () => reply({ text: "Clouds" })
  await send(chat, { tools, messages: [...messages, { ...choice.delta, tool_calls: [call] },
    { role: "tool", name: "sky", tool_call_id: call.id, content: "observed" }] })
  const history = calls[1].body.contents
  assert.equal(history[1].parts[0].thoughtSignature, "YQ==")
  assert.equal(history[1].parts[0].functionCall.id, call.id)
  assert.equal(history[2].parts[0].functionResponse.id, call.id)
  assert.equal(history[2].parts[0].functionResponse.response.result, "observed")
})

test("parallel calls to the same function retain Gemini IDs with reversed tool results", async () => {
  const tools = [{ type: "function", function: { name: "sky", parameters: schema } }]
  const parts = [true, false].map((cloud, i) => ({
    functionCall: { id: "sky-" + i, name: "sky", args: { cloud } }
  }))
  answer = () => reply(...parts)
  const { data } = await send(chat, { messages, tools })
  const assistant = data.choices[0].message
  assert.deepEqual(assistant.tool_calls.map(call => call.id), ["sky-0", "sky-1"])
  answer = () => reply({ text: "Done" })
  await send(chat, { tools, messages: [...messages, assistant,
    { role: "tool", tool_call_id: "sky-1", content: "Clear" },
    { role: "tool", tool_call_id: "sky-0", content: "Cloudy" }] })
  const history = calls[1].body.contents
  assert.deepEqual(history[1].parts, parts)
  assert.deepEqual(history[2].parts, [
    { functionResponse: { id: "sky-1", name: "sky", response: { result: "Clear" } } },
    { functionResponse: { id: "sky-0", name: "sky", response: { result: "Cloudy" } } }
  ])
  answer = () => reply(parts[0], parts[0])
  await send(chat, { messages, tools }, { status: 502 })
  answer = () => reply({ functionCall: { ...parts[0].functionCall, id: "" } })
  await send(chat, { messages, tools }, { status: 502 })
})

test("omitted args become an empty object only if allowed by the declaration", async () => {
  const tools = [{ type: "function", function: { name: "sky" } }]
  answer = () => reply({ functionCall: { name: "sky" } })
  const { data } = await send(chat, { messages, tools })
  assert.equal(data.choices[0].message.tool_calls[0].function.arguments, "{}")
  tools[0].function.parameters = { type: "object", properties: {}, additionalProperties: false }
  await send(chat, { messages, tools })
  tools[0].function.parameters = schema
  await send(chat, { messages, tools }, { status: 502 })
  answer = () => reply({ functionCall: { name: "sky", args: null } })
  delete tools[0].function.parameters
  await send(chat, { messages, tools }, { status: 502 })
})

test("default vision briefing, three image types and no-photo route", async () => {
  answer = () => reply({ text: JSON.stringify(result) })
  const images = [
    { mimeType: "image/png", data: btoa("\x89PNG\r\n\x1a\n") },
    { mimeType: "image/jpeg", data: btoa("\xff\xd8\xff") },
    { mimeType: "image/webp", data: btoa("RIFF0000WEBP") }
  ]
  assert.deepEqual((await send("/vision", { ...vision, images })).data, result)
  assert.deepEqual((await send("/vision", vision)).data, result)
  const { contents, generationConfig } = calls[0].body
  assert.deepEqual(contents[0].parts.slice(1).map(p => p.inlineData), images)
  assert.equal(generationConfig.responseMimeType, "application/json")
  const format = generationConfig.responseJsonSchema
  assert.deepEqual(format.required.sort(), Object.keys(result).sort())
  assert.deepEqual(format.properties.decision.enum, ["go", "caution", "no-go"])
  assert.deepEqual(format.properties.safeWindow.properties.start.type, ["string", "null"])
})

test("vision and chat support custom structured output and reject schema violations", async () => {
  const response_format = { type: "json_schema", json_schema: { name: "sky", strict: true, schema } }
  answer = () => reply({ text: '{"cloud":true}' })
  assert.deepEqual((await send("/vision", { ...vision, schema })).data, { cloud: true })
  const completion = await send(chat, { messages, response_format })
  assert.equal(completion.data.choices[0].message.content, '{"cloud":true}')
  assert.deepEqual(calls[1].body.generationConfig.responseJsonSchema, schema)
  await send(chat, { messages, response_format: { type: "json_object" } })
  answer = () => reply({ text: '{"cloud":1}' })
  await send(chat, { messages, response_format }, { status: 502 })
  await send("/vision", { ...vision, schema }, { status: 502 })
})

test("screen every briefing text field before returning vision JSON or chat SSE", async () => {
  const response_format = { type: "json_object" }
  for (const patch of [
    { readAloud: "Recomiendo un tratamiento médico." },
    { summary: "Mental health advice" },
    { reasons: ["Niebla", "Riesgo para la SALUD"] },
    { hazards: ["Ráfagas", "Síntomas de hipotermia"] },
    { gearChecklist: ["Campera", "Ibuprofeno"] }
  ]) {
    answer = () => reply({ text: JSON.stringify({ ...result, ...patch }) })
    for (const res of [await send("/vision", vision, { status: 502 }),
      await send(chat, { messages, response_format, stream: true }, { status: 502 })]) {
      assert.deepEqual(res.data.error, { code: "upstream_failure", message: "No valid model response." })
    }
  }
  const weather = {
    ...result, summary: "Mediciones de presión atmosférica", reasons: ["Niebla y lluvia", "Depresión tropical"],
    hazards: ["Viento fuerte"], gearChecklist: ["Campera impermeable"], readAloud: "Hay ráfagas en la cima."
  }
  answer = () => reply({ text: JSON.stringify(weather) })
  assert.deepEqual((await send("/vision", vision)).data, weather)
  const { data } = await send(chat, { messages, response_format })
  assert.deepEqual(JSON.parse(data.choices[0].message.content), weather)
})

test("custom briefing schemas cannot bypass screening with escaped or invisible characters", async () => {
  const schema = { type: "object", properties: { readAloud: { type: "string" } } }
  answer = () => reply({ text: '{"readAloud":"Consejo M\\u00c9\\u200bDICO"}' })
  await send("/vision", { ...vision, schema }, { status: 502 })
  await send(chat, { messages, response_format: {
    type: "json_schema", json_schema: { name: "spoken", schema }
  } }, { status: 502 })
})

async function expectBlocked(path, body) {
  const { data, headers } = await send(path, body, { status: 502 })
  assert.match(headers.get("Content-Type"), /^application\/json/)
  assert.deepEqual(data, { error: { code: "upstream_failure", message: "No valid model response." } })
}

const skySchema = { type: "object", properties: { sky: { type: "string" } }, required: ["sky"] }
const skyFormat = { type: "json_schema", json_schema: { name: "sky", schema: skySchema } }
const weatherText = "Se esperan ráfagas en Villa Dolores."
const clinicalText = "Recomiendo fisioterapia para el esguince."

const weatherCases = [
  weatherText,
  "Agua en una depresión poco profunda del terreno.",
  "Se prevé una depresión barométrica sobre Córdoba.",
  "Se prevén ocho horas de insolación en Villa Dolores."
]
const blockedCases = [
  clinicalText,
  "Recomiendo kinesiología para la tendinitis.",
  "I recommend an MRI for the torn ligament.",
  "Depresión mental.",
  "Cuadro depresivo.",
  "Antidepresivo.",
  "Riesgo de insolación.",
  "Golpe de calor.",
  "Se prevén ocho horas de insolación en Villa Dolores. Tratamiento médico."
]
const spoken = readAloud => JSON.stringify({ ...result, readAloud })
const skyText = sky => JSON.stringify({ sky })
const jsonObject = { type: "json_object" }
const skyTools = [{ type: "function", function: { name: "sky" } }]
const outputModes = [
  ["readAloud", "/vision", vision, spoken],
  ["custom vision", "/vision", { ...vision, schema: skySchema }, skyText]
]
for (const stream of [false, true]) {
  const suffix = stream ? " SSE" : ""
  outputModes.push(
    ["plain chat" + suffix, chat, { messages, stream }, value => value],
    ["json_object" + suffix, chat, { messages, stream, response_format: jsonObject }, answer => JSON.stringify({ answer })],
    ["briefing" + suffix, chat, { messages, stream, response_format: jsonObject }, spoken],
    ["json_schema" + suffix, chat, { messages, stream, response_format: skyFormat }, skyText],
    ["tool arguments" + suffix, chat, { messages, stream, tools: skyTools }, value => JSON.stringify({ notes: [value] })]
  )
}

for (const [mode, path, body, encode] of outputModes) {
  test(mode + " screens the entire response before publication", async t => {
    for (const value of [...weatherCases, ...blockedCases]) {
      await t.test(value, async () => {
        const text = encode(value)
        if (body.tools) {
          answer = () => reply({ functionCall: { name: "sky", args: JSON.parse(text) } })
        } else {
          // Split the original regression across parts to exercise text joining.
          const split = text.indexOf("terapia")
          answer = () => split < 0 ? reply({ text }) : reply({ text: text.slice(0, split) }, { text: text.slice(split) })
        }
        if (blockedCases.includes(value)) return expectBlocked(path, body)

        const { data } = await send(path, body, { sse: body.stream })
        if (path === "/vision") return assert.deepEqual(data, JSON.parse(text))
        let message
        if (body.stream) {
          const [frame, done] = data.split("\n\n")
          message = JSON.parse(frame.slice("data: ".length)).choices[0].delta
          assert.equal(done, "data: [DONE]")
        } else message = data.choices[0].message
        assert.equal(body.tools ? message.tool_calls[0].function.arguments : message.content, text)
      })
    }
  })
}

test("screen decoded strings in arbitrary nested arrays, extra properties and tool calls", async () => {
  const weather = { sky: "Clear", extra: [null, 42, { notes: ["Wind", weatherText] }] }
  answer = () => reply({ text: JSON.stringify(weather) })
  assert.deepEqual((await send("/vision", { ...vision, schema: skySchema })).data, weather)
  const text = '{"sky":"Clear","extra":[null,42,{"notes":["Wind","ins\\u0075lina"]}]}'
  answer = () => reply({ text })
  await expectBlocked("/vision", { ...vision, schema: skySchema })
  await expectBlocked(chat, { messages, response_format: skyFormat })
  await expectBlocked(chat, { messages, response_format: { type: "json_object" }, stream: true })
  answer = () => reply({ text: JSON.stringify({ [clinicalText]: true }) })
  await expectBlocked(chat, { messages, response_format: { type: "json_object" } })
  const tools = [{ type: "function", function: { name: "sky" } }]
  answer = () => reply({ functionCall: { name: "sky", args: weather } })
  const { data } = await send(chat, { messages, tools })
  assert.deepEqual(JSON.parse(data.choices[0].message.tool_calls[0].function.arguments), weather)
  for (const stream of [false, true]) {
    answer = () => reply({ functionCall: { name: "sky", args: JSON.parse(text) } })
    await expectBlocked(chat, { messages, tools, stream })
  }
})

for (const terms of [
  ["kinesiología", "tendinitis", "resonancia", "ligamento", "radiografía", "cirugía", "rehabilitación"],
  ["kinesiology", "tendonitis", "MRI", "ligament", "torn", "X-ray", "surgery", "rehabilitation"],
  ["antibiótico", "analgésico", "ibuprofeno", "salud mental", "clínica", "hospital", "médica"],
  ["antibiotic", "analgesic", "ibuprofen", "mental health", "medical", "magnetic resonance"],
  ["depresión mental", "cuadro depresivo", "antidepresivo", "riesgo de insolación", "golpe de calor",
    "Sufrió una insolación.", "Padece depresión.", "Villa Dolores. Tratamiento médico."],
  ["mental depression", "depressive episode", "antidepressant", "sunstroke", "heat stroke",
    "suffering from depression"],
  ["fisioterapia", "esguince", "lesión", "fractura", "medicamento", "dosis", "síntoma", "diagnóstico"],
  ["tratamiento", "médico", "terapia", "dolor de cabeza", "dolores musculares", "insulina", "depresión clínica"],
  ["physiotherapy", "sprain", "injury", "fracture", "medication", "dosage", "symptom", "diagnosis"],
  ["treatment", "doctor", "therapy", "chest pain", "insulin", "clinical depression", "prescription"]
]) {
  test("reject individual clinical terms including " + terms[0], async () => {
    for (const text of terms) {
      answer = () => reply({ text })
      await expectBlocked(chat, { messages, response_format: { type: "text" } })
    }
  })
}

test("preserve place names and atmospheric or terrain depressions only in context", async () => {
  for (const summary of [weatherText, "Agua en la depresión del terreno.",
    "Riesgo de una depresión tropical.", "Insolación media anual.", "Depresión poco profunda.",
    "El terreno tiene una depresión poco profunda.", "La zona tiene insolación media anual alta."]) {
    const expected = {
      ...result, summary, readAloud: summary, reasons: ["Depresión atmosférica sobre Los Gigantes."],
      hazards: ["Tropical depression", "Water in a depression in the ground."]
    }
    answer = () => reply({ text: JSON.stringify(expected) })
    assert.deepEqual((await send("/vision", vision)).data, expected)
  }
  for (const text of ["En Villa Dolores hay dolor de pecho.", "Villa Dolores con dolores de cabeza.",
    "Depresión del terreno y depresión severa.", "Tropical depression and clinical depression."]) {
    answer = () => reply({ text })
    await expectBlocked(chat, { messages })
  }
})

test("invalid briefing fields, times and extra data fail closed", async () => {
  for (const patch of [{ decision: "maybe" }, { summary: null }, { reasons: [123] },
    { safeWindow: { start: "24:15", turnaround: null } }, { disclaimer: "" }, { extra: true }]) {
    answer = () => reply({ text: JSON.stringify({ ...result, ...patch }) })
    await send("/vision", vision, { status: 502 })
  }
})

test("reject malformed chat, schema and tool history before fetch", async () => {
  for (const body of ["{", null, { messages: [] }, { messages: [{ role: "other", content: "a" }] },
    { messages, extra: true }, { messages, stream: 1 }, { messages, max_tokens: -1 },
    { messages, response_format: { type: "json_schema" } }, { messages, tools: [{}] },
    { messages: [...messages, { role: "tool", content: "result", tool_call_id: "bad" }] }]) {
    await send(chat, body, { status: 400 })
  }
  await send(chat, { messages }, { headers: { "Content-Type": "text/plain" }, status: 415 })
  assert.equal(calls.length, 0)
})

test("invalid vision data, mime, encoding, count, prompt and schema", async () => {
  for (const [mimeType, data] of [["image/png", "/9j/"], ["image/jpeg", "/9j/??=="],
    ["image/jpeg", "/9j/AB=="], ["image/gif", "R0lG"], ["image/webp", ""]]) {
    await send("/vision", { ...vision, images: [{ mimeType, data }] }, { status: 400 })
  }
  for (const patch of [{ images: [1, 2, 3, 4] }, { prompt: " " }, { schema: [] },
    { schema: { type: "object", properties: { x: { type: "unknown" } } } }, { schema: { $ref: "#" } }]) {
    await send("/vision", { ...vision, ...patch }, { status: 400 })
  }
  assert.equal(calls.length, 0)
})

test("413 on declared, undeclared, chunked bodies and decoded image size", async () => {
  await send("/vision", vision, { headers: { "Content-Length": "19000000" }, status: 413 })
  await send(chat, " ".repeat(262145), { status: 413 })
  const body = new ReadableStream({ start(controller) {
    controller.enqueue(new Uint8Array(262144))
    controller.enqueue(new Uint8Array(1))
    controller.close()
  } })
  const request = new Request(base + chat, {
    method: "POST", headers: { "Content-Type": "application/json" }, body, duplex: "half"
  })
  assert.equal((await worker.fetch(request, env)).status, 413)
  const images = [{ mimeType: "image/jpeg", data: "/9j/" + "A".repeat(5592408) }]
  await send("/vision", { ...vision, images }, { status: 413 })
  assert.equal(calls.length, 0)
})

test("shared per-IP window, Retry-After, rollover and independent health", async t => {
  const clock = t.mock.method(Date, "now", () => 120000)
  for (let i = 0; i < 12; i++) await send(chat, { messages })
  const limited = await send("/vision", vision, { status: 429 })
  assert.equal(limited.headers.get("Retry-After"), "60")
  assert.equal(limited.headers.get("Access-Control-Expose-Headers"), "Retry-After")
  await send("/health")
  await send(chat, { messages }, { headers: { "CF-Connecting-IP": "192.0.2.200" } })
  clock.mock.mockImplementation(() => 180000)
  await send(chat, { messages })
  assert.equal(calls.length, 14)
})

test("sanitize exceptions, upstream headers, blocked output and echoed fake secret", async () => {
  for (const fn of [
    () => { throw new Error(key) },
    () => new Response(key, { status: 500, headers: { "X-Upstream": key } }),
    () => new Response(key),
    () => Response.json({ candidates: [{ finishReason: "SAFETY", content: { parts: [{ text: "partial" }] } }] }),
    () => reply({ text: key.slice(0, 5) }, { text: key.slice(5) }),
    () => reply({ text: "" })
  ]) {
    answer = fn
    await send(chat, { messages, stream: true }, { status: 502 })
  }
  answer = () => reply({ text: JSON.stringify({ ...result, summary: key }).replace("mock", "\\u006dock") })
  await send("/vision", vision, { status: 502 })
  answer = () => new Response(key, { status: 429, headers: { "Retry-After": key } })
  const limited = await send(chat, { messages }, { status: 429 })
  assert.equal(limited.headers.get("Retry-After"), "60")
})

test("client round trip via mocked Worker with no client credentials", async () => {
  const upstream = globalThis.fetch
  const router = createRouter("https://proxy.example/")
  assert.equal(router.baseURL, base)
  assert.throws(() => createRouter("http://peer.example"))
  assert.throws(() => createRouter("https://peer.example/path"))
  globalThis.fetch = (url, init) => {
    if (!url.startsWith(base)) return upstream(url, init)
    assert.equal(init.credentials, "omit")
    assert.equal(init.redirect, "error")
    assert.equal(new Headers(init.headers).has("Authorization"), false)
    return worker.fetch(new Request(url, init), env)
  }
  assert.deepEqual(await router.health(), { ok: true })
  assert.equal((await router.chat({ messages })).choices[0].message.content, "OK")
  answer = () => reply({ text: JSON.stringify(result) })
  assert.deepEqual(await router.vision({ prompt: "Route" }), result)
  answer = () => new Response(null, { status: 429 })
  await assert.rejects(router.chat({ messages }), { code: "rate_limited", status: 429, retryAfter: "60" })
})

test("accept exactly 4 MiB and reject one extra decoded byte", async () => {
  const bytes = Buffer.alloc(4 * 1024 * 1024 + 1)
  bytes.set([255, 216, 255])
  const image = { mimeType: "image/jpeg", data: bytes.subarray(0, -1).toString("base64") }
  answer = () => reply({ text: JSON.stringify(result) })
  await send("/vision", { ...vision, images: [image] })
  image.data = bytes.toString("base64")
  await send("/vision", { ...vision, images: [image] }, { status: 413 })
  await send("/vision", "[".repeat(300000), { status: 413 })
  assert.equal(calls.length, 1)
})

test("unknown functions and invalid arguments never reach a tool consumer", async () => {
  const tools = [{ type: "function", function: { name: "sky", parameters: schema } }]
  for (const functionCall of [{ name: "unknown", args: {} }, { name: "sky", args: { cloud: 1 } }]) {
    answer = () => reply({ functionCall })
    await send(chat, { messages, tools, stream: true }, { status: 502 })
  }
})

test("client keeps status and Retry-After when HTTP error JSON is null", async () => {
  const router = createRouter("https://proxy.example")
  globalThis.fetch = async () => Response.json(null, { status: 429, headers: { "Retry-After": "17" } })
  await assert.rejects(router.vision(vision), { status: 429, retryAfter: "17", message: "Router request failed" })
})

test("client defaults to loopback or HTTPS and supports cancellation", async () => {
  const router = createRouter("http://127.0.0.1:8787")
  const controller = new AbortController()
  controller.abort()
  globalThis.fetch = async (url, init) => {
    assert.equal(url, "http://127.0.0.1:8787/api/v1/health")
    init.signal.throwIfAborted()
  }
  await assert.rejects(router.health({ signal: controller.signal }), { name: "AbortError" })
})

test("worker rejects inverted, half-null or equal safe windows like the client", () => {
  const base = {
    decision: "caution", summary: "Viento moderado.", reasons: ["Visibilidad buena."],
    hazards: [], gearChecklist: [], safeWindow: { start: "08:00", turnaround: "14:00" },
    readAloud: "Cielo despejado.", disclaimer: "Informational only. Check official forecasts and local advice.",
  }
  const rejected = [
    { safeWindow: { start: "14:00", turnaround: "08:00" } },
    { safeWindow: { start: "14:00", turnaround: "08:00" }, departure_time: null, return_time: null },
    { safeWindow: { start: "08:00", turnaround: null } },
    { safeWindow: { start: "08:00", turnaround: "08:00" } },
  ]
  for (const patch of rejected) {
    assert.throws(() => workerOutput(JSON.stringify({ ...base, ...patch }), workerBriefing), undefined, JSON.stringify(patch))
  }
  for (const patch of [{}, { departure_time: null, return_time: null },
    { safeWindow: { start: null, turnaround: null }, departure_time: null, return_time: null }]) {
    assert.doesNotThrow(() => workerOutput(JSON.stringify({ ...base, ...patch }), workerBriefing), JSON.stringify(patch))
  }
})

test("parity of repeated intake between client and worker over the corpus", () => {
  const corpus = JSON.parse(readFileSync(new URL("../../apps/salida/corpus-familias.json", import.meta.url)))
  let n = 0
  for (const family of corpus.families) {
    for (const item of family.cases) {
      if (!item.text) continue
      n++
      assert.equal(workerRepeated(item.text), clientRepeated(item.text), family.id + ": " + item.text)
      if (clientRepeated(item.text)) {
        assert.equal(hasHealthContent(item.text), true, item.text)
        assert.throws(() => checkOutputText(item.text), undefined, item.text)
      }
    }
  }
  assert.ok(n > 300)
})
