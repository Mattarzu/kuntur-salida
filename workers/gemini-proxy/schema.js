import { hasRepeatedIntake } from "./intake.js"
export const disclaimer = "Informational only. Check official forecasts and local advice."
const text = { type: "string" }
const list = { type: "array", items: text }
const time = { type: ["string", "null"], description: "Local HH:MM (24-hour) or null" }

function record(properties) {
  return { type: "object", properties, required: Object.keys(properties), additionalProperties: false }
}

const briefingFields = {
  decision: { type: "string", enum: ["go", "caution", "no-go"] },
  summary: text,
  reasons: list,
  safeWindow: record({ start: time, turnaround: time }),
  hazards: list,
  gearChecklist: list,
  readAloud: text,
  disclaimer: { type: "string", enum: [disclaimer] }
}

// Structured departure and return, optional so earlier contract B replies still match.
export const briefing = {
  ...record({
    ...briefingFields,
    departure_time: { ...time, description: "Local departure HH:MM or null" },
    return_time: { ...time, description: "Local return HH:MM or null" }
  }),
  required: Object.keys(briefingFields)
}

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
  /\b(?:diagnos\w*|tratamiento\w*|treatment\w*|enfermedad\w*|illness\w*|disease\w*)\b/,
  /\b(?:(?:fisio|quimio)?terap\w*|(?:physio|chemo)?therap\w*|rehab(?:ilit\w*)?)\b/,
  /\b(?:(?:k|qu)inesiolog\w*|tend[io]nitis|ligament\w*|torn|desgarr\w*|rotura de tendon)\b/,
  /\b(?:mri|rmn|resonancias?|magnetic resonance|radiograf\w*|radiograph\w*|rayos x|x[- ]?rays?)\b/,
  /\b(?:cirugi\w*|cirujan\w*|quirurg\w*|surgery|surgeries|surgical|surgeons?)\b/,
  /\b(?:psiq\w*|psico\w*|psych\w*|ansiedad|anxiety|panico|panic|suicid\w*)\b/,
  // Depression and insolation also describe the terrain or weather. Require
  // local clinical cues without exempting the rest of the sentence.
  /\b(?:depresiv[ao]s?|depressive|antidepres\w*)\b/,
  /\bdepresion (?:mental|severa|grave|mayor|posparto|cronica)\b/,
  /\b(?:mental|severe|major|postpartum|chronic|suffer(?:s|ed|ing)? from) depression\b/,
  /\b(?:sufr(?:ir|e|io)|padec(?:er|e|io)|cuadro de) (?:una )?(?:insolacion|depresion)\b/,
  /\b(?:riesgo de|casos? de|evitar|prevenir) (?:una )?insolacion\b/,
  /\b(?:dosis|dosific\w*|dosage\w*|doses?|dosing|pastilla\w*|pills?|farmac\w*|prescri\w*|inhalador\w*|inhalers?)\b|\d\s*mg\b/,
  /\b(?:insulina?|remedios?|inyeccion\w*|injections?|vacunas?|vaccines?)\b/,
  /\b(?:ibuprofen\w*|paracetamol|acetaminophen|aspirin\w*|analges\w*|antibiot\w*|antihistamin\w*)\b/,
  /\b(?:sintoma\w*|symptom\w*|headache\w*|fiebre|fever|mareo\w*|dizz\w*)\b/,
  /\b(?:dolor(?:es|os[ao]s?|id[ao]s?)?|duelen?|pains?|painful|painkiller\w*)\b/,
  /\b(?:esguince\w*|sprain\w*|fractur\w*|torcedura\w*|luxacion\w*|dislocation\w*|broken bones?)\b/,
  /\b(?:nause\w*|vomit\w*|asma|asthma|diabet\w*|lesion\w*|injur\w*|herida\w*|wounds?|sangrado|bleeding)\b/,
  /\b(?:hipotermia|hypothermia|sunstroke|heat ?stroke|golpe de calor|deshidrat\w*|dehydrat\w*)\b/,
  /\b(?:mal de (?:altura|montana)|(?:altitude|mountain) sickness|presion arterial|blood pressure)\b/,
  /\b(?:frecuencia cardiaca|heart rate|primeros auxilios|first aid|botiquin\w*)\b/,
  /\b(?:jarabes?|syrups?)\b/
]

export function checkOutputText(value) {
  if (typeof value === "string") {
    // Exclude only the matched place name from the check.
    // Other words in the same string still count. Never edit the actual output.
    const normalized = value.normalize("NFKD").toLowerCase()
      .replace(/[\p{M}\p{Cf}]/gu, "").replace(/\s+/g, " ")
      .replace(/\bvilla dolores\b/g, " ")
    check(!healthTerms.some(pattern => pattern.test(normalized)))
    check(!hasRepeatedIntake(value))
  } else if (Array.isArray(value)) {
    value.forEach(checkOutputText)
  } else if (object(value)) {
    for (const [key, child] of Object.entries(value)) {
      checkOutputText(key)
      checkOutputText(child)
    }
  }
}

export function output(text, schema) {
  const result = JSON.parse(text)
  if (!matches(result, schema)) throw new Error()
  checkOutputText(result)
  if ((schema.properties?.decision && schema.properties?.safeWindow) ||
      ("decision" in result && "safeWindow" in result)) {
    if (schema !== briefing && !matches(result, briefing)) throw new Error()
    if (!string(result.summary) || !string(result.readAloud)) throw new Error()
    for (const t of Object.values(result.safeWindow)) {
      if (t !== null && !/^([01]\d|2[0-3]):[0-5]\d$/.test(t)) throw new Error()
    }
    const hhmm = t => t === null || /^([01]\d|2[0-3]):[0-5]\d$/.test(t)
    for (const key of ["departure_time", "return_time"]) {
      if (key in result && !hhmm(result[key])) throw new Error()
    }
    // La ventana se valida por sí sola, igual que en el cliente: no puede estar
    // invertida ni a medias, aunque departure_time y return_time sean null o no vengan.
    const windowStart = result.safeWindow.start
    const windowEnd = result.safeWindow.turnaround
    if ((windowStart === null) !== (windowEnd === null) ||
        (windowStart !== null && windowEnd !== null && !(windowStart < windowEnd))) throw new Error()
    const departure = "departure_time" in result ? result.departure_time : result.safeWindow.start
    const back = "return_time" in result ? result.return_time : result.safeWindow.turnaround
    // Igual que el cliente: un campo null no propone hora y se acepta.
    if (("departure_time" in result && departure !== null && departure !== result.safeWindow.start) ||
        ("return_time" in result && back !== null && back !== result.safeWindow.turnaround) ||
        (("departure_time" in result || "return_time" in result) &&
          departure && back && !(departure < back))) throw new Error()
  }
  return result
}
