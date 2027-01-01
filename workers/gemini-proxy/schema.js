export const disclaimer = "Informational only. Check official forecasts and local advice."
const text = { type: "string" }
const list = { type: "array", items: text }
const time = { type: ["string", "null"], description: "Local HH:MM (24-hour) or null" }

function record(properties) {
  return { type: "object", properties, required: Object.keys(properties), additionalProperties: false }
}

export const briefing = record({
  decision: { type: "string", enum: ["go", "caution", "no-go"] },
  summary: text,
  reasons: list,
  safeWindow: record({ start: time, turnaround: time }),
  hazards: list,
  gearChecklist: list,
  readAloud: text,
  disclaimer: { type: "string", enum: [disclaimer] }
})

export const object = value => value !== null && typeof value === "object" && !Array.isArray(value)
export const string = (value, max = 32768) =>
  typeof value === "string" && value.length <= max && value.trim().length > 0

export function check(condition) {
  if (!condition) throw new TypeError()
}

export function fields(value, allowed) {
  check(object(value) && Object.keys(value).every(key => allowed.includes(key)))
}

// Bound the schema language shared by vision, chat and function declarations.
export function validateSchema(schema) {
  check(object(schema) && schema.type === "object" && JSON.stringify(schema).length <= 16384)
  function visit(node, depth) {
    check(depth <= 8)
    fields(node, ["type", "description", "title", "enum", "properties", "required", "additionalProperties", "items"])
    const types = [node.type].flat()
    check(types.length === 1 || (types.length === 2 && types.includes("null")))
    check(types.every(t => ["object", "array", "number", "integer", "boolean", "string", "null"].includes(t)))
    for (const key of ["title", "description"]) {
      if (key in node) check(typeof node[key] === "string")
    }
    if ("enum" in node) {
      check(Array.isArray(node.enum) && node.enum.length && node.enum.every(v =>
        v === null || Number.isFinite(v) || typeof v === "string" || typeof v === "boolean"))
    }
    if (types.includes("object")) {
      if ("properties" in node) check(object(node.properties))
      if ("additionalProperties" in node) check(typeof node.additionalProperties === "boolean")
      if ("required" in node) {
        check(Array.isArray(node.required) && node.required.every(key =>
          typeof key === "string" && Object.hasOwn(node.properties ?? {}, key)))
      }
      for (const child of Object.values(node.properties ?? {})) visit(child, depth + 1)
    } else {
      check(!("properties" in node || "required" in node || "additionalProperties" in node))
    }
    if (types.includes("array")) visit(node.items, depth + 1)
    else check(!("items" in node))
  }
  visit(schema, 0)
  return schema
}

export function matches(value, schema) {
  const types = [schema.type].flat()
  if (schema.enum && !schema.enum.includes(value)) return false
  if (value === null) return types.includes("null")
  if (Array.isArray(value)) return types.includes("array") && value.every(v => matches(v, schema.items))
  if (object(value)) {
    const props = schema.properties ?? {}
    return types.includes("object") && (schema.required ?? []).every(k => Object.hasOwn(value, k)) &&
      Object.entries(value).every(([k, v]) => Object.hasOwn(props, k)
        ? matches(v, props[k]) : schema.additionalProperties !== false)
  }
  if (typeof value === "number" && !Number.isFinite(value)) return false
  return types.includes(typeof value) || (types.includes("integer") && Number.isInteger(value))
}

// Screen decoded prose, including accented Spanish and invisible formatting.
// Keep weather terms like atmospheric pressure distinct from blood pressure.
const healthTerms = [
  /\b(?:medic(?:[ao]\w*|in\w*|s)?|clinic\w*|doctor\w*|hospital\w*|salud|health\w*)\b/,
  /\b(?:diagnos\w*|tratamiento\w*|treatment\w*|terapia\w*|therapy|enfermedad\w*|illness\w*|disease\w*)\b/,
  /\b(?:psiq\w*|psico\w*|psych\w*|ansiedad|anxiety|panico|panic|suicid\w*)\b/,
  /\b(?:depresion(?! (?:atmosferica|tropical))|(?<!tropical |atmospheric )depression)\b/,
  /\b(?:dosis|dosage\w*|doses?|pastilla\w*|pills?|farmac\w*|prescri\w*|inhalador\w*|inhalers?)\b|\d\s*mg\b/,
  /\b(?:ibuprofen\w*|paracetamol|acetaminophen|aspirin\w*|analges\w*|antibiot\w*|antihistamin\w*)\b/,
  /\b(?:sintoma\w*|symptom\w*|dolor\w*|pain|painful|painkiller\w*|headache\w*|fiebre|fever|mareo\w*|dizz\w*)\b/,
  /\b(?:nause\w*|vomit\w*|asma|asthma|diabet\w*|lesion\w*|injur\w*|herida\w*|wounds?|sangrado|bleeding)\b/,
  /\b(?:hipotermia|hypothermia|insolacion|heat ?stroke|golpe de calor|deshidrat\w*|dehydrat\w*)\b/,
  /\b(?:mal de (?:altura|montana)|(?:altitude|mountain) sickness|presion arterial|blood pressure)\b/,
  /\b(?:frecuencia cardiaca|heart rate|primeros auxilios|first aid|botiquin\w*)\b/
]

function checkBriefingText(result) {
  // Also cover partial briefings requested via a custom schema.
  for (const field of ["summary", "readAloud", "reasons", "hazards", "gearChecklist"]) {
    const value = result[field]
    for (const entry of Array.isArray(value) ? value : [value]) {
      if (typeof entry !== "string") continue
      const normalized = entry.normalize("NFKD").toLowerCase().replace(/[\p{M}\p{Cf}]/gu, "").replace(/\s+/g, " ")
      check(!healthTerms.some(pattern => pattern.test(normalized)))
    }
  }
}

export function output(text, schema) {
  const result = JSON.parse(text)
  if (!matches(result, schema)) throw new Error()
  checkBriefingText(result)
  if ((schema.properties?.decision && schema.properties?.safeWindow) ||
      ("decision" in result && "safeWindow" in result)) {
    if (schema !== briefing && !matches(result, briefing)) throw new Error()
    if (!string(result.summary) || !string(result.readAloud)) throw new Error()
    for (const t of Object.values(result.safeWindow)) {
      if (t !== null && !/^([01]\d|2[0-3]):[0-5]\d$/.test(t)) throw new Error()
    }
  }
  return result
}
