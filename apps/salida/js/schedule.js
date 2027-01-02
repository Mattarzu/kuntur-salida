// Criterio de la ronda 3: el texto libre generado no puede contener horas de
// reloj, coincidan o no con la ventana. La salida y el regreso se informan solo
// en los campos estructurados departure_time y return_time, y la interfaz los
// muestra desde safeWindow, que esos campos deben igualar. Las duraciones
// («4 horas», «2 a 3 horas», «unas 3 horas») y las medidas siguen permitidas.

// Dígitos decimales de cualquier escritura a ASCII, y números romanos Unicode.
const romanGlyphs = new Map(
  [..."ⅠⅡⅢⅣⅤⅥⅦⅧⅨⅩⅪⅫ"].map((glyph, i) => [glyph, String(i + 1)]),
);
function foldDigits(text) {
  return text.replace(/\p{Nd}|[\u2160-\u217f]/gu, (ch) => {
    const glyph = ch.toUpperCase();
    if (romanGlyphs.has(glyph)) return " a las " + romanGlyphs.get(glyph) + " ";
    const cp = ch.codePointAt(0);
    if (cp >= 0x30 && cp <= 0x39) return ch;
    let start = cp;
    while (start > 0 && /\p{Nd}/u.test(String.fromCodePoint(start - 1)) && cp - start < 9) start--;
    return String(cp - start);
  });
}

const spanish = (
  "cero una dos tres cuatro cinco seis siete ocho nueve diez once doce trece catorce quince " +
  "dieciseis diecisiete dieciocho diecinueve veinte veintiuna veintiuno veintidos veintitres"
).split(" ");
const english = (
  "zero one two three four five six seven eight nine ten eleven twelve thirteen fourteen fifteen " +
  "sixteen seventeen eighteen nineteen twenty"
).split(" ");
const wordValue = new Map();
spanish.forEach((word, i) => wordValue.set(word, i));
english.forEach((word, i) => wordValue.set(word, i));
for (const [word, value] of Object.entries({
  un: 1, uno: 1, veintiun: 1 + 20, "twenty-one": 21, "twenty-two": 22, "twenty-three": 23,
  "twenty one": 21, "twenty two": 22, "twenty three": 23,
})) wordValue.set(word, value);
const wordHour = new RegExp(
  "\\b(" + [...wordValue.keys()].sort((a, b) => b.length - a.length).join("|") + ")\\b",
  "g",
);

const minuteWords = {
  cinco: "05", diez: "10", quince: "15", veinte: "20", veinticinco: "25", treinta: "30",
  "treinta y cinco": "35", cuarenta: "40", "cuarenta y cinco": "45", cincuenta: "50",
  "cincuenta y cinco": "55",
  five: "05", ten: "10", fifteen: "15", twenty: "20", "twenty five": "25", "twenty-five": "25",
  thirty: "30", "thirty five": "35", "thirty-five": "35", forty: "40", "forty five": "45",
  "forty-five": "45", fifty: "50", "fifty five": "55", "fifty-five": "55",
  "05": "05", "10": "10", "15": "15", "20": "20", "25": "25", "30": "30", "35": "35",
  "40": "40", "45": "45", "50": "50", "55": "55",
  5: "05", 10: "10", 15: "15", 20: "20", 25: "25", 30: "30", 35: "35", 40: "40", 45: "45", 50: "50", 55: "55",
};
const minuteAlt = Object.keys(minuteWords).sort((a, b) => b.length - a.length).join("|");

const iso = /\b\d{4}-\d{2}-\d{2}(?:t\d{2}:\d{2}(?::\d{2})?)?\b/g;

// Unidades de medida o duración que convierten un número en cantidad.
const quantityUnit =
  /^(?:[.,]\d+)?\s*(?:[°º%]|[ºo]\s*c\b|(?:mm|cm|km|m|msnm|hpa|mb|kg|g|gr|mg|ml|l|j|km\/h|m\/s|grados?|metros?|kilometros?|milimetros?|centimetros?|minutos?|min|segundos?|litros?|nudos?|kilometers?|meters?|miles?|feet|degrees?|persons?|personas?|dias?|days?)\b)/;
const hourUnit = /^\s*(?:h|hs|hrs|hr|horas?|hours?|hrs?)\b\.?/;
const dayPart = /^\s*(?:h(?:s|rs)?\s+)?(?:(?:de|in|por) la (?:manana|madrugada|tarde|noche)|del mediodia|a\.?\s?m\b|p\.?\s?m\b|am\b|pm\b|o'?clock\b|en punto\b|sharp\b)/;
const meridiem = /^\s*(?:[ap]\.?\s?m\b\.?)/;

// Indicaciones horarias delante del número.
const clockCue =
  /(?:\b(?:a|ante|hacia|para|desde|hasta|sobre|entre|de|pasadas|cerca de|alrededor de)\s+(?:las?|los)\s+|\b(?:las?|los)\s+|\b(?:at|by|before|after|until|till|around|from|past|to|tipo|sobre las|cerca de las)\s+|\bhora\s*:?\s*|\bhorario\s*:?\s*|[:=]\s*)$/;
const relativeCue =
  /\b(?:antes|despues|luego|no antes|no despues|a mas tardar|a partir|mas tarde|mas temprano|before|after|by|until|till|past|later than|earlier than|no later than)\s+(?:(?:de|que)\s+)?(?:(?:las?|los)\s+)?$/;
const rangeJoin = /^\s*(?:[-–—−]|a|y|al|hasta|and|to|-)\s*(?:las?\s+|los\s+)?$/;

const durationCue =
  /\b(?:de|durante|duracion(?: estimada)?|dura|duran|entre|unas?|aproximadamente|cerca de|alrededor de|proximas?|ultimas?|siguientes|por|en|quedan|faltan|lleva|esperan|preven|mas tarde|antes|despues)\s*:?\s*$/;

function proposesWindow(text) {
  const claims = text
    .replace(
      /\bventana(?: segura)?[: ]+(?:sin definir|no definida|indefinida|ninguna|no disponible|nula)\b/g,
      "",
    )
    .replace(/\b(?:sin|ninguna|no(?: [a-z]+){0,6}) (?:una )?ventana\b/g, "");
  return /\b(?:ventana (?:segura|recomendada|de salida|favorable|disponible|de tiempo)|hay (?:una )?ventana)\b|\bventana: (?!sin definir|ninguna|no )/.test(
    claims,
  );
}

export function containsClockTime(value) {
  let text = foldDigits(String(value))
    .normalize("NFKC")
    .toLowerCase()
    .normalize("NFKD")
    .replace(/[\p{M}\p{Cf}]/gu, "")
    .replace(/\s+/g, " ");
  text = text.replace(iso, " fecha ");

  // Palabras que nombran una hora por sí solas.
  if (/\b(?:mediodia|medianoche|noon|midday|midnight)\b/.test(text)) return true;
  // «en punto», «o'clock» y am/pm son marcas horarias.
  if (/\b(?:\d{1,2}|[a-z]+)\s*(?:o'?clock|en punto)\b/.test(text)) return true;

  // Minutos dictados, antes de pasar las palabras a cifras, para reconocer
  // minutos menores de 25 («ocho y diez») y minutos en inglés («eight thirty»).
  const hourWord = "(?:\\d{1,2}|" + [...wordValue.keys()].sort((a, b) => b.length - a.length).join("|") + ")";
  const hourNumber = (token) => (/^\d+$/.test(token) ? Number(token) : wordValue.get(token));
  const spokenMinute = new RegExp(
    "\\b(" + hourWord + ")\\s+(?:(y|and)\\s+)?(" + minuteAlt + "|menos\\s+(?:cinco|diez|cuarto|five|ten|quarter)|(?:horas?|hours?)\\s+(?:y\\s+)?(?:\\d{1,2}|" + minuteAlt + ")(?:\\s+(?:minutos?|minutes?))?)\\b",
    "g",
  );
  text = text.replace(spokenMinute, (all, h, joiner, m, offset, whole) => {
    const hour = hourNumber(h);
    if (hour === undefined || hour > 24) return all;
    const before = whole.slice(0, offset);
    const after = whole.slice(offset + all.length);
    // «entre 20 y treinta minutos», «20 y cuarenta km/h»: rango de cantidades.
    const spelledHours = /^(?:horas?|hours?)\b/.test(m);
    if (quantityUnit.test(after) && !(spelledHours && /^\s*(?:minutos?|minutes?)\b/.test(after))) return all;
    if (!spelledHours && /^\s*(?:minutos?|minutes?)\b/.test(after)) return all;
    // «duración de ocho horas quince minutos» sigue siendo una duración.
    if (spelledHours && durationCue.test(before)) return all;
    if (/\b(?:entre|between)\s*$/.test(before) && !/\b(?:las?|hora)\s*$/.test(before)) return all;
    let minute;
    const menos = m.match(/^menos\s+(cinco|diez|cuarto|five|ten|quarter)$/);
    const horas = m.match(/^(?:horas?|hours?)\s+(?:y\s+)?(\d{1,2}|[a-z]+(?:-[a-z]+)?)(?:\s+(?:minutos?|minutes?))?$/);
    if (menos) {
      const sub = { cinco: 5, diez: 10, cuarto: 15, five: 5, ten: 10, quarter: 15 }[menos[1]];
      const prev = (hour + 23) % 24;
      return prev + ":" + String(60 - sub).padStart(2, "0");
    }
    if (horas) minute = minuteWords[horas[1]] ?? (/^\d{1,2}$/.test(horas[1]) && Number(horas[1]) < 60 ? horas[1].padStart(2, "0") : undefined);
    else minute = minuteWords[m];
    if (!minute) return all;
    // «X y YY» sin «a las» también es hora, salvo que sea un rango de cantidades.
    return hour + ":" + minute;
  });
  // Números escritos con palabras.
  text = text.replace(wordHour, (word) => String(wordValue.get(word)));
  text = text
    .replace(/\b(\d{1,2})\s+(?:y\s+)?(?:media|half)\b/g, "$1:30")
    .replace(/\b(\d{1,2})\s+(?:y\s+)?(?:cuarto|quarter)\b/g, "$1:15")
    .replace(/\b(?:quarter|media hora)\s+(?:past|pasada[s]? de las|despues de las)\s+(\d{1,2})\b/g, "$1:15")
    .replace(/\b(\d{1,2})\s+menos\s+cuarto\b/g, "$1:45");

  text = text
    .replace(/\b(\d{1,2})\s*h\s*([0-5]\d)\b/g, "$1:$2")
    .replace(/\b(\d{1,2})[:.]([0-5]\d)\b(?=\s*(?:h|hs|hrs)\b)/g, "$1:$2");

  // Números romanos ASCII solo junto a una indicación horaria: «a las IX».
  text = text.replace(
    /\b(xxiv|xxiii|xxii|xxi|xx|xix|xviii|xvii|xvi|xv|xiv|xiii|xii|xi|ix|viii|vii|vi|iv|x|v|iii|ii)\b/g,
    (all, roman, offset, whole) => {
      const before = whole.slice(0, offset);
      if (!clockCue.test(before) && !relativeCue.test(before)) return all;
      const values = { i: 1, v: 5, x: 10 };
      let total = 0;
      for (let i = 0; i < roman.length; i++) {
        const v = values[roman[i]];
        total += v < (values[roman[i + 1]] ?? 0) ? -v : v;
      }
      return String(total);
    },
  );

  // Fechas con barras («12/08/2027», «12/08») no son horas.
  text = text.replace(/\b\d{1,2}\/\d{1,2}(?:\/\d{2,4})?\b/g, " fecha ");

  // Horas compactas de 3 o 4 dígitos: «0800 hs», «1400h», «830 am», «Salida 0730».
  const compact = /(?<!\d)\d{3,4}(?!\d)/g;
  for (const token of text.matchAll(compact)) {
    const raw = token[0];
    const hh = Number(raw.length === 3 ? raw.slice(0, 1) : raw.slice(0, 2));
    const mm = Number(raw.slice(-2));
    if (hh > 23 || mm > 59) continue;
    const before = text.slice(0, token.index);
    const after = text.slice(token.index + raw.length);
    if (quantityUnit.test(after) || /^\s*(?:msnm|m\b|metros?)/.test(after)) continue;
    if (/^\s*(?:h|hs|hrs|hr)\b/.test(after) || meridiem.test(after) || dayPart.test(after)) return true;
    if (/\b(?:salida|salir|salimos|sale|regreso|regresar|volver|volvemos|partida|inicio|empezar|llegada)\s*:?\s*$/.test(before)) return true;
  }

  const number = /(?<!\d)\d{1,2}(?!\d)/g;
  for (const token of text.matchAll(number)) {
    const before = text.slice(0, token.index);
    const after = text.slice(token.index + token[0].length);
    const cue = clockCue.test(before) || relativeCue.test(before);

    // HH:MM, HH.MM y HH,MM. Con unidad de medida detrás es un decimal.
    const minutes = after.match(/^\s*[:.]\s*\d{2}(?!\d)|^\s*,\s*\d{2}(?!\d)/);
    if (minutes) {
      const rest = after.slice(minutes[0].length);
      if (quantityUnit.test(rest) && !/^\s*:/.test(minutes[0]) && !cue) continue;
      return true;
    }
    // am/pm o parte del día.
    if (meridiem.test(after) || dayPart.test(after)) return true;
    if (quantityUnit.test(after)) continue;
    // «2 to 3 hours»: «to» delante de un número seguido de horas es duración.
    if (/\bto\s+$/.test(before) && (hourUnit.test(after) || quantityUnit.test(after))) continue;
    if (cue) {
      // «las 24 horas» nombra una duración; «a las 8 h» es una hora de reloj.
      const bareLas = /\b(?:las|los)\s+$/.test(before) && !/\b(?:a|ante|hacia|para|desde|hasta|sobre|entre|de|pasadas)\s+(?:las|los)\s+$/.test(before);
      const durationColon = /:\s*$/.test(before) && hourUnit.test(after) && !dayPart.test(after);
      if (!(bareLas && hourUnit.test(after) && !dayPart.test(after)) && !durationColon) return true;
    }
    if (hourUnit.test(after)) {
      // «3 h» es duración salvo en un rango «20 h a 22 h».
      const unit = after.match(hourUnit)[0];
      const rest = after.slice(unit.length);
      const next = rest.match(/^\s*(?:[-–—−]|a|y|and|to)\s*(\d{1,2})\s*(?:h|hs|hrs)\b/);
      const dash = rest.match(/^\s*[-–—−]\s*(\d{1,2})\s*(?:h|hs|hrs)\b/);
      if ((next || dash) && !durationCue.test(before)) return true;
      // «h» abreviada sin indicación de duración («Salir 3 h») cuenta como hora.
      if (!next && !dash && /^\s*(?:h|hs|hrs|hr)\b/.test(unit) && !durationCue.test(before)) return true;
      // «Salimos alrededor de 8 hs»: con verbo de salida o regreso es una hora.
      if (
        !next && !dash && /^\s*(?:h|hs|hrs|hr)\b/.test(unit) &&
        /\b(?:alrededor de|cerca de|sobre)\s*$/.test(before) &&
        /\b(?:sal\w*|part\w*|regres\w*|volv\w*|empez\w*|arranc\w*|leave|depart\w*|return\w*|start\w*)\b/.test(before)
      ) return true;
      continue;
    }
    // Rangos sin unidad: «de 3 a 4», «entre 3 y 4», «3–4».
    const join = after.match(/^\s*(?:[-–—−]|a|y|al|hasta|and|to)\s*(?:las?\s+|los\s+)?(\d{1,2})(?!\d)/);
    if (join) {
      const rest = after.slice(join[0].length);
      // «03–04 h» es un rango horario; «2-3 horas» con «de» delante es duración.
      const dashRange = /^\s*[-–—−]/.test(join[0]) && hourUnit.test(rest);
      if (quantityUnit.test(rest) || (hourUnit.test(rest) && !dashRange)) continue;
      if (dashRange) return true;
      if (/^\s*[:.]\s*\d{2}/.test(rest)) return true;
      if (/\b(?:entre|de|from|between)\s*$/.test(before) || /^\s*[-–—−]/.test(join[0])) return true;
      // «Empezar 8 a 14»: rango sin «de» con verbo de salida o inicio.
      if (
        /^\s*(?:a|to)\s/.test(join[0]) &&
        /\b(?:sal\w*|part\w*|regres\w*|volv\w*|empez\w*|arranc\w*|comenz\w*|leave|depart\w*|return\w*|start\w*)\b/.test(before)
      ) return true;
    }
  }
  return false;
}

export function matchesSchedule(value, { start }, date) {
  const text = foldDigits(String(value))
    .normalize("NFKC")
    .toLowerCase()
    .normalize("NFKD")
    .replace(/[\p{M}\p{Cf}]/gu, "")
    .replace(/\s+/g, " ");
  if (!start && proposesWindow(text)) return false;
  if (start && text.match(/\d{4}-\d{2}-\d{2}/g)?.some((day) => day !== date)) return false;
  return !containsClockTime(value);
}
