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

export function validateBriefing(b) {
  const text = (v) => typeof v === "string" && v.trim() && v.length <= 1800;
  const list = (v) => Array.isArray(v) && v.length <= 30 && v.every(text);
  const time = (v) => v === null || (typeof v === "string" && /^([01]\d|2[0-3]):[0-5]\d$/.test(v));
  if (
    !["go", "caution", "no-go"].includes(b?.decision) ||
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
  return b;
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
    "Usá solo los datos meteorológicos, el terreno y el equipo. Indicá horas locales del primer día con fecha en el resumen. No asumas que el perfil es completo.",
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
      response_format: { type: "json_object" },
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
  return validateBriefing(data);
}
