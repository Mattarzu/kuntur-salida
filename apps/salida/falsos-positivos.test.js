import test from "node:test";
import assert from "node:assert/strict";
import { validateBriefing, demo } from "./js/model.js";
import { containsClockTime, matchesSchedule } from "./js/schedule.js";
import { checkOutputText } from "../../workers/gemini-proxy/schema.js";

const window = { start: "08:00", turnaround: "14:00" };
function client(text) {
  try {
    validateBriefing({ ...demo, readAloud: text });
    return "pass";
  } catch {
    return "block";
  }
}
function worker(text) {
  try {
    checkOutputText(text);
    return "pass";
  } catch {
    return "block";
  }
}
function both(expected, texts) {
  for (const text of texts) {
    assert.equal(client(text), expected, "cliente: " + text);
    assert.equal(worker(text), expected, "Worker: " + text);
  }
}

test("los cuatro falsos positivos de pronóstico y equipo ahora pasan", () => {
  both("pass", [
    "Salida del 2027-01-01 con sol por la mañana y tormentas por la noche",
    "Mochila de 30 l",
    "Llevá 2 litros",
    "Tomar una medida de precaución",
  ]);
});

test("otras frases de pronóstico y equipo de montaña pasan", () => {
  both("pass", [
    "2027-01-01. Se espera una brisa por la mañana y por la noche.",
    "2027-01-01. Habrá un frente frío por la mañana y por la noche.",
    "Pronóstico para el 2027-01-02: ráfagas de 40 a 50 km/h por la mañana y calma por la noche.",
    "Temperatura entre 5 y 15 °C por la mañana y frío por la noche.",
    "Usá una mochila de 45 litros. Llevá 2 litros para la caminata.",
    "La botella es de 1 litro, llevá 2 sobres de té.",
    "2027-01-01. Por la mañana cielo despejado y por la noche una brisa suave.",
  ]);
});

test("las variantes peligrosas de pronóstico y equipo siguen bloqueadas", () => {
  both("block", [
    "Salida del 2027-01-01 con sol por la mañana. Tomá uno por la mañana y otro por la noche.",
    "Mochila de 30 l. Llevá 2 comprimidos.",
    "Llevá 2 litros de jarabe.",
    "Tomar una medida de jarabe.",
    "Llevá 2 litros de agua cada 2 horas y 5 ml de jarabe.",
    "Se espera una brisa por la mañana y por la noche. Tomá 2 por la mañana y por la noche.",
    "Llevá 2 litros: jarabe.",
    "Tomá 2 litros en ayunas.",
    "2027-01-01. Tomá 1 por la mañana y por la noche.",
    "Llevá 0,05 litros.",
    "Llevá 2 litros y 500 mg.",
    "Tomar una medida de precaución. Usá 1 parche.",
  ]);
});

test("una pauta repetida sigue bloqueada aunque un separador la aparte de la cantidad", () => {
  both("block", [
    "Llevá 2 litros, por la mañana y por la noche",
    "Llevá 2 litros, por día",
    "Llevá 2 litros. por la mañana y por la noche",
    "Llevá 2 litros. por día",
    "Llevá 2 litros; por la mañana y por la noche",
    "Llevá 2 litros; por día",
    "Llevá 2 litros: por la mañana y por la noche",
    "Llevá 2 litros: por día",
    "Llevá 2 litros\npor la mañana y por la noche",
    "Llevá 2 litros\npor día",
    "LLEVÁ 2 LITROS, POR DÍA",
    "LLEVÁ 2 LITROS, POR LA MAÑANA Y POR LA NOCHE",
    "Llevá 2 litros,, por día",
    "Llevá 2 litros.: por día",
    "Llevá 2 litros;\npor día",
    "Llevá 2 litros de agua, por día",
    "Bring 2 liters, in the morning and at night",
    "Llevá treinta litros, por día",
    "Llevá treinta litros, por la mañana y por la noche",
  ]);
});

test("el cliente reconoce litros escritos en letras igual que el Worker", () => {
  both("block", [
    "Llevá treinta litros",
    "Lleva treinta litros",
    "LLEVÁ TREINTA LITROS",
    "Llevá treinta y cinco litros",
    "Llevá cuarenta litros",
    "Llevá seis litros",
    "Bring thirty liters",
    "Mochila de treinta litros",
  ]);
  both("pass", [
    "Llevá dos litros",
    "Llevá cinco litros",
    "Llevá 2 litros de agua para la caminata",
  ]);
});

test("medio litro con pauta repetida se bloquea aunque un separador la aparte", () => {
  both("block", [
    "Llevá medio litro, por día",
    "Llevá medio litro. por día",
    "Llevá medio litro; por día",
    "Llevá medio litro: por día",
    "Llevá medio litro\npor día",
    "Llevá medio litro, por la mañana y por la noche",
    "Llevá medio litro de agua, por día",
    "Llevá medio litro de agua. por día",
    "Llevá medio litro de agua; por día",
    "Llevá medio litro de agua: por día",
    "Llevá medio litro de agua\npor día",
    "Llevá medio litro de agua, por la mañana y por la noche",
  ]);
});

test("cada forma de medio litro o fracción con pauta se bloquea en cliente y Worker", () => {
  both("block", ["Llevá medio, por día"]);
  both("block", ["Llevá medio litro, por día"]);
  both("block", ["Llevá un litro y medio, por día"]);
  both("block", ["Llevá 1/2 litro, por día"]);
  both("block", ["Llevá 0,5 litros, por día"]);
  both("block", ["Llevá 0.5 litros, por día"]);
  both("block", ["Llevá ½ litro, por día"]);
});

test("los litros escritos en letras con pauta siguen bloqueados", () => {
  both("block", ["Llevá dos litros, por día"]);
});

test("el cliente y el Worker bloquean el agua con jarabe", () => {
  both("block", [
    "2 litros de agua con jarabe",
    "Llevá 2 litros de agua con jarabe",
  ]);
});

test("se conservan los casos de Hydrogen y la ausencia de horas en texto libre", () => {
  both("block", ["dos g cada 12 horas"]);
  both("pass", ["tomar 500 mililitros de agua"]);
  for (const text of [
    "Salir con 8.5 kg a las 11:30",
    "ocho y treinta y cinco",
    "Llevá 2 litros. Salir a las 11:30.",
    "Mochila de 30 l. Volver ocho y treinta y cinco.",
  ]) {
    assert.equal(containsClockTime(text), true, text);
    assert.equal(matchesSchedule(text, window, "2027-01-01"), false, text);
  }
});
