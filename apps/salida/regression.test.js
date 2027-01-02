import test from "node:test";
import assert from "node:assert/strict";
import { matchesSchedule } from "./js/schedule.js";
import { wordsToNumbers } from "./js/content.js";
import { briefing, demo, validateBriefing } from "./js/model.js";

const window = { start: "08:00", turnaround: "14:00" };
const date = "2027-01-01";

test("clock expressions of every family are compared with the verified window", () => {
  for (const text of [
    "Salir a las 8.30 y volver a las 14:00.",
    "Inicio previsto a las 14:00.",
    "Salida recomendada para las 14:00.",
    "Regresar antes de las 08:00.",
    "Salir a las ocho y treinta.",
    "Salir a las ocho treinta.",
    "Volver a las veintiuno.",
    "Salir desde las 14:00.",
    "Volver hasta las 08:00.",
    "Regreso previsto para las 08:00.",
    "Salir a las 8 y 30.",
    "Volver a las catorce treinta.",
    "Partida a las 8h30.",
    "Salir a las 8,30.",
    "La salida es a las 14:00.",
    "Regresar a más tardar a las 08:00.",
    "Volvemos a las 8:00.",
  ])
    assert.equal(matchesSchedule(text, window, date), false, text);
  assert.equal(
    matchesSchedule("Salir a las 12 de la noche.", { start: "12:00", turnaround: "16:00" }, date),
    false,
  );
  // Ronda 3: el texto libre no puede contener horas de reloj, aunque coincidan.
  assert.equal(
    matchesSchedule("Salir a las 12 de la noche.", { start: "00:00", turnaround: "06:00" }, date),
    false,
  );
});

test("durations are not clock times and clock expressions are rejected even when they match", () => {
  for (const text of [
    "Caminata de 3 horas, salir a las 08:00.",
    "Marcha de 2 h. Volver a las 14:00.",
    "Salir a las 08:00 y volver a las 14:00.",
    "Salida prevista a las 8.00, regreso antes de las 14:00.",
    "Salir a las ocho y volver a las catorce.",
  ])
    assert.equal(matchesSchedule(text, window, date), false, text);
  for (const text of ["Caminata de 3 horas.", "Marcha de 2 h.", "Unas 3 horas.", "Tramo de 2 a 3 horas."])
    assert.equal(matchesSchedule(text, window, date), true, text);
  for (const text of ["Caminata de 3 horas.", "Lluvia durante 3 horas.", "Unas 3 horas de marcha."])
    assert.equal(matchesSchedule(text, { start: null, turnaround: null }, date), true, text);
});

function screened(text) {
  try {
    validateBriefing({ ...sample, readAloud: text });
    return false;
  } catch (error) {
    assert.match(error.message, /contenido/i, text);
    return true;
  }
}

test("intake patterns and common mountain drugs are screened", () => {
  for (const text of [
    "Tomar 1 comprimido cada 8 horas.",
    "Tomar 1 g cada 12 horas.",
    "Una cápsula cada 6 horas.",
    "Tomar 500 mg.",
    "Tomar 5 ml de jarabe.",
    "Dos puff si hace falta.",
    "20 gotas antes de subir.",
    "Acetazolamida",
    "DEXAMETASONA",
    "diclofenac",
    "Naproxeno",
    "ketorolac",
    "Dipirona",
    "cefalexina",
    "Ibuprofeno",
    "paracetamol",
    "Aspirina",
    "nifedipina",
    "sildenafil",
  ])
    assert.equal(screened(text), true, text);
  for (const text of [
    "PRECAUCIÓN",
    "Precaución: ráfagas en la cumbre.",
    "Caminata de 3 horas.",
    "Gotas de lluvia sobre la carpa.",
    "Villa Dolores",
    "Llevar frutas deshidratadas y correas de repuesto.",
    "Depresión del terreno cerca del sendero.",
    "Agua, abrigo y linterna.",
  ])
    assert.equal(screened(text), false, text);
});

test("quantities and intervals depend on context within the same sentence", () => {
  for (const text of [
    "200 g de frutos secos",
    "1 litro de agua cada 2 horas",
    "revisá el equipo cada 3 horas",
    "llevá 500 ml de agua",
    "controlá el equipo cada 3 horas",
    "Tomá una foto. Revisá el equipo cada 3 horas.",
    "Tomá 500 ml de agua cada 2 horas.",
  ])
    assert.equal(screened(text), false, text);
  // Recorte conservador: la comida en gramos con pauta repetida se bloquea.
  assert.equal(screened("Llevá 30 g de frutos secos cada 2 horas."), true);
  for (const text of [
    "1 comprimido cada 8 horas",
    "1 g cada 12 horas",
    "tomá 1 g cada 8 h",
    "Ingerí 5 ml",
    "Administrá 2 ml cada 4 horas",
    "Tomá cada 6 horas",
    "Tomá agua y 1 g",
    "500 mg",
    "10 mcg",
    "acetazolamida",
    "dexametasona",
    "diclofenac",
    "naproxeno",
    "ketorolac",
    "dipirona",
    "cefalexina",
  ])
    assert.equal(screened(text), true, text);
});

const sample = {
  ...demo,
  summary: "2027-01-01. Cielo despejado por la mañana.",
  reasons: ["Viento leve"],
  safeWindow: { start: "08:00", turnaround: "14:00" },
  readAloud: "Salir temprano.",
};

function personalBriefing(changes) {
  const content = JSON.stringify({ ...sample, ...changes });
  const run = { json: async () => ({ choices: [{ message: { content } }] }) };
  const router = { base: "https://provider.example", credential: crypto.randomUUID(), model: "test" };
  const hours = Array.from({ length: 24 }, (_, i) => ({
    time: "2027-01-01T" + String(i).padStart(2, "0") + ":00",
  }));
  return briefing(run, router, "test", { clima: { hours } });
}

test("structured departure and return use a strict HH:MM range and logical order", async () => {
  const ok = await personalBriefing({ departure_time: "08:00", return_time: "14:00" });
  assert.equal(ok.departure_time, "08:00");
  assert.equal(ok.return_time, "14:00");
  assert.equal((await personalBriefing({ departure_time: null, return_time: null, safeWindow: { start: null, turnaround: null }, summary: "Sin fecha." })).departure_time, null);
  for (const patch of [
    { departure_time: "8:00" },
    { departure_time: "24:00" },
    { return_time: "14:60" },
    { departure_time: "08:30" },
    { return_time: "13:00" },
    { departure_time: "14:00", return_time: "08:00" },
    { departure_time: 800 },
  ])
    await assert.rejects(personalBriefing(patch), undefined, JSON.stringify(patch));
  assert.throws(() => validateBriefing({ ...sample, departure_time: "23:60" }));
  validateBriefing({ ...sample, departure_time: "08:00", return_time: "14:00" });
});

test("review variants are rejected through the whole briefing", async () => {
  for (const readAloud of [
    "Salir a las 8.30 y volver a las 14:00.",
    "Inicio previsto a las 14:00.",
    "Salida recomendada para las 14:00.",
    "Regresar antes de las 08:00.",
    "Salir a las ocho y treinta.",
    "Salir a las ocho treinta.",
    "Volver a las veintiuno.",
  ])
    await assert.rejects(personalBriefing({ readAloud }), /ventana/i, readAloud);
  await assert.rejects(personalBriefing({ readAloud: "Caminata de 3 horas, salir a las 08:00." }), /ventana/i);
  assert.equal(
    (await personalBriefing({ readAloud: "Caminata de 3 horas.", departure_time: null, return_time: null }))
      .readAloud,
    "Caminata de 3 horas.",
  );
  for (const readAloud of ["Tomar 1 comprimido cada 8 horas.", "Acetazolamida para la altura."])
    await assert.rejects(personalBriefing({ readAloud }), /contenido/i, readAloud);
});

test("spelled-out hundreds join the following tens or units", () => {
  assert.equal(wordsToNumbers("ciento cincuenta"), "150");
  assert.equal(wordsToNumbers("ciento cincuenta miligramos"), "150 miligramos");
  assert.equal(wordsToNumbers("two hundred fifty"), "250");
});

test("conservative repeated intake: food grams, small volumes and drink elsewhere block", () => {
  for (const text of [
    "Con comida, 1 g cada 8 horas.",
    "0,5 g de novalgina con pan cada 8 horas.",
    "30 g de frutos secos, 1 g de polvo cada 8 horas.",
    "Tomar 5 ml con agua cada 8 horas.",
    "Tomar 5 ml de rivotril con agua cada 8 horas.",
    "Con un poco de jugo, 2 ml cada 6 horas.",
    "Tomá un sorbo de agua cada 2 horas.",
    "Tomá 50 ml de agua cada hora",
    "Llevar 2 litros de agua y tomar 500 ml cada 2 horas.",
    "Tomar 500 ml cada 2 horas con agua",
  ])
    assert.equal(screened(text), true, text);
  for (const text of [
    "Tomá 500 ml de agua cada 2 horas.",
    "medio litro de agua cada hora",
    "1 litro de agua cada 2 horas",
    "Drink 500 ml of water every 2 hours",
    "100 ml de agua cada hora",
    "0,1 l de agua cada hora",
  ])
    assert.equal(screened(text), false, text);
});

test("drink exception rejects any other quantity or added substance in the clause", () => {
  for (const text of [
    "500 ml de agua con media cucharadita cada 6 horas.",
    "500 ml de agua con medio ml cada 8 horas.",
    "500 ml de agua con medio sobre cada 8 horas.",
    "500 ml de agua con medio sachet cada 8 horas.",
    "500 ml de agua con media medida cada 8 horas.",
    "500 ml de agua con medio cada 8 horas.",
    "Drink 500 ml of water with half every 8 hours.",
    "medio litro de agua con media cucharadita cada 6 horas.",
    "Tomá 500 ml de agua con media cucharadita cada 6 horas.",
    "500 ml de agua con media cucharadita c/8",
    "500 ml de agua con media cucharadita x 6 horas",
    "500 ml de agua con media cucharadita cada hora",
    "500 ml de agua con media cucharadita 3 veces al día",
    "Tomar 500 ml de agua con rivotril cada 8 horas.",
    "500 ml de agua con polvo cada 8 horas.",
  ])
    assert.equal(screened(text), true, text);
  for (const text of [
    "Tomá 500 ml de agua cada 2 horas.",
    "medio litro de agua cada hora",
    "100 ml de agua cada hora",
    "0,1 l de agua cada hora",
  ])
    assert.equal(screened(text), false, text);
});

test("hydration whitelist matches only a complete plain drink sentence", () => {
  for (const text of [
    "Mezclá el polvo en 500 ml de agua cada 8 horas.",
    "Disolvé el polvo en 500 ml de agua cada 8 horas.",
    "Diluir el polvo en 500 ml de agua cada 6 horas.",
    "Revolver el polvo en 500 ml de agua cada 8 horas.",
    "Agregá el polvo a 500 ml de agua cada 8 horas.",
    "Echá el polvo en 500 ml de agua cada 8 horas.",
    "Mix the powder in 500 ml of water every 8 hours.",
    "Stir the powder into 500 ml of water every 8 hours.",
    "Disolvé el polvo en medio litro de agua cada 8 horas.",
    "Mezclá el polvo en 500 ml de agua c/8.",
    "Cada 8 horas, 5 ml.",
    "Cada 8 horas 1 g.",
    "Every 8 hours, 5 ml.",
    "Cada 6 horas, 2 ml de rivotril.",
    "Cada 8 horas, 500 ml de agua con el sobre.",
    "Cada 8 horas, 500 ml de agua con media cucharadita.",
    "Cada 8 horas tomá 500 ml de agua con el sobre.",
    "Con comida, 1 g cada 8 horas.",
    "0,5 g de novalgina con pan cada 8 horas.",
    "30 g de frutos secos, 1 g de polvo cada 8 horas.",
    "Tomar 5 ml con agua cada 8 horas.",
    "Tomar 5 ml de rivotril con agua cada 8 horas.",
    "Con un poco de jugo, 2 ml cada 6 horas.",
    "500 ml de agua con media cucharadita cada 6 horas.",
    "500 ml de agua con medio ml cada 8 horas.",
    "500 ml de agua con medio sobre cada 8 horas.",
    "500 ml de agua con medio sachet cada 8 horas.",
    "500 ml de agua con media medida cada 8 horas.",
    "500 ml de agua con medio cada 8 horas.",
    "Drink 500 ml of water with half every 8 hours.",
    "medio litro de agua con media cucharadita cada 6 horas.",
    "Tomá 500 ml de agua con media cucharadita cada 6 horas.",
    "500 ml de agua con media cucharadita c/8",
    "500 ml de agua con media cucharadita x 6 horas",
    "500 ml de agua con media cucharadita cada hora",
    "500 ml de agua con media cucharadita 3 veces al día",
    "Tomar 500 ml de agua con rivotril cada 8 horas.",
    "500 ml de agua con polvo cada 8 horas.",
    "500 ml de agua y polvo cada 8 horas.",
    "500 ml de agua más polvo cada 8 horas.",
    "Beber 250 ml de agua cada 1 hora de ascenso.",
    "Take a 20 minute break every 2 hours.",
  ])
    assert.equal(screened(text), true, text);
  for (const text of [
    "Tomá 500 ml de agua cada 2 horas.",
    "medio litro de agua cada hora",
    "100 ml de agua cada hora",
    "0,1 l de agua cada hora",
    "Tomá 500 ml de agua fría cada 2 horas.",
    "Cada 2 horas, tomá 500 ml de agua.",
    "Drink 500 ml of water every 2 hours.",
    "Llevá 2 litros de agua.",
  ])
    assert.equal(screened(text), false, text);
});
