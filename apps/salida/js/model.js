import { hasHealthContent } from "./content.js";
import { matchesSchedule } from "./schedule.js";

const disclaimer = "Informational only. Check official forecasts and local advice.";
export const demo = {
  decision: "caution",
  summary: "Posibles tormentas por la tarde. Planificá un regreso temprano.",
  reasons: ["La inestabilidad aumenta después de las 14:00.", "Ráfagas de hasta 45 km/h en la cumbre."],
  hazards: [],
  safeWindow: { start: "07:00", turnaround: "11:30" },
  gearChecklist: ["Agua y comida", "Abrigo impermeable", "Mapa y linterna", "Protección solar"],
  readAloud: "",
  disclaimer,
};

// Contrato B para chat estructurado. Visión lo aplica por defecto en el Worker.
const prose = { type: "string" };
const items = { type: "array", items: prose };
const clock = { type: ["string", "null"], description: "HH:MM local o null" };
const closed = (properties) => ({
  type: "object",
  properties,
  required: Object.keys(properties),
  additionalProperties: false,
});
const briefingFields = {
  decision: { type: "string", enum: ["go", "caution", "no-go"] },
  summary: prose,
  reasons: items,
  safeWindow: closed({ start: clock, turnaround: clock }),
  hazards: items,
  gearChecklist: items,
  readAloud: prose,
  disclaimer: { type: "string", enum: [disclaimer] },
};
// Salida y retorno como campos estructurados HH:MM. Opcionales para aceptar
// informes del contrato B anterior; si vienen, mandan sobre safeWindow.
const timeFields = {
  departure_time: { ...clock, description: "Hora de salida HH:MM local o null" },
  return_time: { ...clock, description: "Hora de retorno HH:MM local o null" },
};
const schema = {
  ...closed({ ...briefingFields, ...timeFields }),
  required: Object.keys(briefingFields),
};

function freeText(b) {
  return [b.summary, ...b.reasons, ...b.hazards, ...b.gearChecklist, b.readAloud];
}

export function validateBriefing(b) {
  const knownFields = (obj, shape) =>
    obj &&
    typeof obj === "object" &&
    !Array.isArray(obj) &&
    Object.keys(obj).every((key) => Object.hasOwn(shape.properties, key));
  const text = (v) => typeof v === "string" && v.trim() && v.length <= 1800;
  const list = (v) => Array.isArray(v) && v.length <= 30 && v.every(text);
  const time = (v) => v === null || (typeof v === "string" && /^([01]\d|2[0-3]):[0-5]\d$/.test(v));
  if (
    !knownFields(b, schema) ||
    !knownFields(b.safeWindow, schema.properties.safeWindow) ||
    !["go", "caution", "no-go"].includes(b.decision) ||
    !text(b.summary) ||
    !list(b.reasons) ||
    !b.reasons.length ||
    !list(b.hazards) ||
    !list(b.gearChecklist) ||
    !text(b.readAloud) ||
    !time(b.safeWindow?.start) ||
    !time(b.safeWindow?.turnaround) ||
    b.disclaimer !== disclaimer
  ) {
    throw new Error("Informe incompleto o inválido.");
  }
  // La ventana se valida por sí sola: no puede estar invertida ni a medias,
  // aunque departure_time y return_time sean null o no vengan.
  const { start: windowStart, turnaround: windowEnd } = b.safeWindow;
  if (
    (windowStart === null) !== (windowEnd === null) ||
    (windowStart !== null && windowEnd !== null && !(windowStart < windowEnd))
  ) {
    throw new Error(
      "Informe descartado. No se pudo verificar la ventana propuesta con el pronóstico horario.",
    );
  }
  const timed = ["departure_time", "return_time"].filter((key) => Object.hasOwn(b, key));
  if (timed.some((key) => !time(b[key]))) {
    throw new Error("Informe incompleto o inválido.");
  }
  if (timed.length) {
    const departure = Object.hasOwn(b, "departure_time") ? b.departure_time : b.safeWindow.start;
    const back = Object.hasOwn(b, "return_time") ? b.return_time : b.safeWindow.turnaround;
    if (
      // El esquema admite null: un campo nulo no propone hora y se acepta.
      (Object.hasOwn(b, "departure_time") && departure !== null && departure !== b.safeWindow.start) ||
      (Object.hasOwn(b, "return_time") && back !== null && back !== b.safeWindow.turnaround) ||
      (departure && back && !(departure < back))
    ) {
      throw new Error(
        "Informe descartado. No se pudo verificar la ventana propuesta con el pronóstico horario.",
      );
    }
  }
  if (freeText(b).some(hasHealthContent)) {
    throw new Error("Informe descartado por contenido no permitido. Podés consultar el pronóstico horario.");
  }
  return b;
}

// El contrato B sólo incluye HH:MM. Nunca trasladar una hora al día
// siguiente para que encaje en el pronóstico.
export function coveredWindow(report, hours) {
  const { start, turnaround } = report.safeWindow;
  const first = hours?.[0]?.time;
  const last = hours?.at(-1)?.time;
  const dates = report.summary.match(/\b\d{4}-\d{2}-\d{2}\b/g);
  if (
    report.decision !== "no-go" &&
    first &&
    last &&
    start &&
    turnaround &&
    start < turnaround &&
    dates?.length &&
    dates.every((date) => date === first.slice(0, 10)) &&
    first <= dates[0] + "T" + start &&
    dates[0] + "T" + turnaround <= last
  ) {
    return report.safeWindow;
  }
  return { start: null, turnaround: null };
}

export function routerURL(value, peer) {
  const url = new URL(value);
  if (
    (url.protocol !== "https:" &&
      !(url.protocol === "http:" && ["localhost", "127.0.0.1"].includes(url.hostname))) ||
    url.origin === peer.origin ||
    url.username ||
    url.password ||
    url.search ||
    url.hash
  ) {
    throw new Error("Elegí un proveedor HTTPS distinto del peer.");
  }
  return url.href.replace(/\/$/, "");
}

export async function briefing(run, router, instructions, results, photo) {
  const prompt = [
    instructions,
    "No incluyas contenido médico ni consejos de salud en ningún campo.",
    "Usá solo los datos meteorológicos, el terreno y el equipo. Incluí en summary únicamente la fecha local de la primera muestra en formato AAAA-MM-DD. Limitá safeWindow a ese día y al intervalo observado. Si no hay ventana verificable usá null en ambas horas. No asumas que el perfil es completo.",
    "No escribas horas de reloj en summary, reasons, hazards, gearChecklist ni readAloud: ninguna hora, en cifras, letras, otro sistema de escritura ni números romanos, ni horas relativas como «antes de las» o «después de las», en español o inglés. Las duraciones como «4 horas» sí están permitidas. Con horas nulas no sugieras una ventana.",
    "Indicá la salida y el retorno en departure_time y return_time (HH:MM o null), iguales a safeWindow.start y safeWindow.turnaround, con departure_time anterior a return_time.",
    "Devolvé solo JSON con estos tipos: decision (go, caution o no-go), summary y readAloud (texto), reasons, hazards y gearChecklist (listas de texto), safeWindow con start y turnaround (HH:MM o null), disclaimer con el valor literal " +
      disclaimer,
    JSON.stringify(results),
  ].join("\n");
  const headers = { "Content-Type": "application/json" };
  let data;
  if (photo && !router.credential) {
    data = await run.json(router.base + "/vision", {
      method: "POST",
      headers,
      body: JSON.stringify({ prompt, images: [photo] }),
    });
  } else {
    if (router.credential) headers.Authorization = "Bearer " + router.credential;
    const body = {
      model: router.model,
      messages: [{ role: "user", content: prompt }],
      response_format: router.credential
        ? { type: "json_object" }
        : { type: "json_schema", json_schema: { name: "briefing", strict: true, schema } },
    };
    const response = await run.json(router.base + "/chat/completions", {
      method: "POST",
      headers,
      body: JSON.stringify(body),
    });
    try {
      data = JSON.parse(response.choices[0].message.content);
    } catch {
      throw new Error("El modelo no devolvió un informe JSON.");
    }
  }
  const result = validateBriefing(data);
  const { start, turnaround } = result.safeWindow;
  const hours = results.clima?.hours;
  const verified = coveredWindow(result, hours);
  const date = hours?.[0]?.time.slice(0, 10);
  if (
    start !== verified.start ||
    turnaround !== verified.turnaround ||
    !freeText(result).every((text) => matchesSchedule(text, verified, date))
  ) {
    throw new Error(
      "Informe descartado. No se pudo verificar la ventana propuesta con el pronóstico horario.",
    );
  }
  return result;
}
