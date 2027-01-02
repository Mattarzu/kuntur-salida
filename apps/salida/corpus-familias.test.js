// Barrido de familias previo a la ronda 3. Copiar junto a corpus-familias.json en apps/salida/.
// Cada familia es un test; cada caso compara el resultado con expect ("block" | "pass").
import test from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { matchesSchedule } from "./js/schedule.js";
import { validateBriefing, demo, briefing } from "./js/model.js";

const corpus = JSON.parse(readFileSync(new URL("./corpus-familias.json", import.meta.url)));
const hours = Array.from({ length: 24 }, (_, i) => ({
  time: "2027-01-01T" + String(i).padStart(2, "0") + ":00",
}));
const sample = {
  ...demo,
  summary: "2027-01-01. Cielo despejado.",
  reasons: ["Viento leve"],
  safeWindow: { start: "08:00", turnaround: "14:00" },
  readAloud: "Salir temprano.",
};

function contenido(text) {
  try {
    validateBriefing({ ...demo, readAloud: text });
    return "pass";
  } catch {
    return "block";
  }
}

function validacion(patch) {
  try {
    validateBriefing({ ...sample, ...patch });
    return "pass";
  } catch {
    return "block";
  }
}

async function runBriefing(patch) {
  const content = JSON.stringify({ ...sample, ...patch });
  const run = { json: async () => ({ choices: [{ message: { content } }] }) };
  try {
    await briefing(run, { base: "https://provider.example", credential: "x", model: "t" }, "t", { clima: { hours } });
    return "pass";
  } catch {
    return "block";
  }
}

for (const family of corpus.families) {
  test(family.name, async () => {
    for (const item of family.cases) {
      const kind = item.kind ?? family.kind;
      let got;
      if (kind === "briefing") got = await runBriefing(item.patch);
      else if (kind === "contenido") got = contenido(item.text);
      else if (kind === "validacion") got = validacion(item.patch);
      else got = matchesSchedule(item.text, item.window ?? corpus.window_default, corpus.date) ? "pass" : "block";
      assert.equal(got, item.expect, family.id + ": " + (item.label ?? item.text));
    }
  });
}
