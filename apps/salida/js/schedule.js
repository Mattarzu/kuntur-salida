// Los números sin minutos también pueden ser medidas. Interpretarlos como
// horas solo con una indicación horaria o dentro de un rango sin unidades.
const candidate =
  /(?<!\d)(?<hour>\d{1,2})(?:\s*:\s*(?<minutes>\d+))?(?:\s*(?:(?<period>[ap])\.?\s*m\b\.?|(?<unit>hs?|hrs?|horas?)\b))?(?!\d)/g;
const measure =
  /^(?:[.,]\d+)?\s*(?:[°º%]|(?:mm|cm|m|km|hpa|mb|j|grados?|metros?|kilómetros?|milímetros?|minutos?|litros?|nudos?)\b)/;
const cue = /\b(?:las?|hora|horario|ventana(?: segura)?)\s*:?\s*$/;
const separator = /^\s*(?:[-–—−]|(?:a|hasta|y|al)\s*(?:las?\s+)?)\s*$/;
const iso = /\d{4}-\d{2}-\d{2}/g;

// También se reciben horas dictadas, en especial en readAloud.
const words = (
  "cero una dos tres cuatro cinco seis siete ocho nueve diez once doce trece catorce quince " +
  "dieciseis diecisiete dieciocho diecinueve veinte veintiuna veintiuno veintidos veintitres"
).split(" ");
const wordValue = new Map(words.map((word, i) => [word, i]));
wordValue.set("un", 1);
wordValue.set("dieciséis", 16);
wordValue.set("veintidós", 22);
wordValue.set("veintitrés", 23);
wordValue.set("veintiún", 21);
// "veintiuna" antes que "una", y formas con tilde, para no partir la palabra.
const wordHour = new RegExp(
  "\\b(" + [...wordValue.keys()].sort((a, b) => b.length - a.length).join("|") + ")\\b",
  "g",
);

function clock({ hour, minutes = "00", period }, sharedPeriod) {
  period ??= sharedPeriod;
  if (period) {
    if (hour < 1 || hour > 12) return null;
    hour = (hour % 12) + (period === "p" ? 12 : 0);
  }
  return String(hour).padStart(2, "0") + ":" + minutes;
}

const minuteValue = {
  cinco: "05", diez: "10", quince: "15", veinte: "20", veinticinco: "25", treinta: "30",
  "treinta y cinco": "35", cuarenta: "40", "cuarenta y cinco": "45", cincuenta: "50",
  "cincuenta y cinco": "55",
};
const minuteWords = new RegExp(
  "\\b(\\d{1,2})\\s+(?:y\\s+)?(" +
    Object.keys(minuteValue).sort((a, b) => b.length - a.length).join("|") +
    ")\\b",
  "g",
);
// «a las 8 y 10» dicta minutos; «entre 8 y 10» es un rango.
const clockCueBefore = (whole, offset) =>
  /\b(?:las?|hora|salir|salida|partir|partida|inicio|volver|regresar|regreso|retorno)\s*$/.test(
    whole.slice(0, offset),
  );

const departureWord =
  /\b(?:salir|sal[ií]|sale|salen|salga|salimos|salida|partir|part[ií]|parta|parten|partida|inicio|iniciar|inici[aá]|comenzar|comienzo|arranc\w*|empezar)\b/g;
const returningWord =
  /\b(?:regres\w*|volver|volv[eé]|volvemos|vuelv\w+|vuelta|retorn\w*|retorno)\b/g;

function proposesWindow(text) {
  // Admitir «sin ventana segura» y «no se pudo definir una ventana».
  const claims = text
    .replace(
      /\bventana(?: segura)?[: ]+(?:sin definir|no definida|indefinida|ninguna|no disponible|nula)\b/g,
      "",
    )
    .replace(/\b(?:sin|ninguna|no(?: [a-záéíóúñ]+){0,6}) (?:una )?ventana\b/g, "");
  return /\b(?:ventana (?:segura|recomendada|de salida|favorable|disponible|de tiempo)|hay (?:una )?ventana)\b|\bventana: (?!sin definir|ninguna|no )/.test(
    claims,
  );
}

export function matchesSchedule(value, { start, turnaround }, date) {
  const text = value
    .normalize("NFKC")
    .toLowerCase()
    .replace(/\p{Cf}/gu, "")
    .replace(/\s+/g, " ");
  if (!start && proposesWindow(text)) return false;
  if (start && text.match(iso)?.some((day) => day !== date)) return false;

  // No interpretar los guiones de una fecha como separadores de horas.
  const prose = text
    .replace(iso, " ")
    .replace(/\bmedianoche\b/g, "00:00")
    .replace(/\bmediod[ií]a\b/g, "12:00")
    .replace(wordHour, (word) => wordValue.get(word))
    // «veinte y media» y «20 y cuarto» son horas con minutos.
    .replace(/\b(\d{1,2})\s+(?:y\s+)?media\b/g, "$1:30")
    .replace(/\b(\d{1,2})\s+(?:y\s+)?cuarto\b/g, "$1:15")
    .replace(/\b(\d{1,2})\s+menos\s+cuarto\b/g, (_, hour) =>
      String((Number(hour) + 23) % 24).padStart(2, "0") + ":45",
    )
    // Minutos dictados: «ocho y treinta», «ocho treinta», «8 y 45».
    .replace(minuteWords, (_, hour, word) => hour + ":" + minuteValue[word])
    .replace(
      /\b(\d{1,2})\s+y\s+([0-5]?\d)\b(?!\s*(?:y\b|[-–—−]|(?:a|hasta|al)\b))/g,
      (all, hour, minute, offset, whole) =>
        Number(minute) >= 13 || clockCueBefore(whole, offset) ? hour + ":" + minute.padStart(2, "0") : all,
    )
    .replace(/\b(\d{1,2})\s+([0-5]\d)\b(?!\s*(?:y\b|[-–—−]|(?:a|hasta|al)\b))/g, (all, hour, minute) =>
      Number(minute) >= 13 ? hour + ":" + minute : all,
    )
    // Horas con h intermedia: «8h30», «8 h 30».
    .replace(/\b(\d{1,2})\s*h\s*([0-5]\d)\b/g, "$1:$2")
    // Horas con coma: «8,30». Con unidad detrás sigue siendo una medida («8,30 km»).
    .replace(
      /\b(\d{1,2}),([0-5]\d)\b(?!\s*(?:[°º%]|mm\b|cm\b|km\b|m\b|hpa\b|mb\b|kg\b|metros?\b|kilómetros?\b|milímetros?\b|grados?\b|litros?\b|nudos?\b))/g,
      (all, hour, minute, offset, whole) =>
        clockCueBefore(whole, offset) || /\b(?:salir|salida|volver|regreso|retorno)\s*$/.test(whole.slice(0, offset))
          ? hour + ":" + minute
          : all,
    )
    // Horas con punto: «8.30». Un decimal seguido de unidad sigue siendo medida.
    .replace(/\b(\d{1,2})\.([0-5]\d)\b(?!\s*(?:[°º%]|mm\b|cm\b|km\b|m\b|hpa\b|mb\b|kg\b|metros?\b|kilómetros?\b|milímetros?\b|grados?\b|litros?\b|nudos?\b))/g, "$1:$2")
    .replace(
      /\b(\d{1,2})(?:\s*h(?:s|oras?)?)?\s+de la (mañana|madrugada|tarde|noche)\b/g,
      (_, hour, part) => {
        const value = Number(hour);
        // «12 de la noche» es medianoche; «12 de la tarde» es mediodía.
        if (part === "noche" && value === 12) return "00:00";
        if (value < 1 || value > 12) return hour + " " + part;
        // Conservar am/pm para que un rango comparta el sufijo: «de 8 a 10 pm».
        const morning = part === "mañana" || part === "madrugada";
        return String(value) + (morning ? " am" : " pm");
      },
    )
    .replace(
      /\b(\d{1,2})(?:\s*h(?:s|oras?)?)?\s+(?:del|al) mediod[ií]a\b/g,
      (_, hour) => (Number(hour) === 12 ? "12:00" : hour),
    );
  const tokens = [...prose.matchAll(candidate)];
  for (let i = 0; i < tokens.length; i++) {
    const token = tokens[i];
    const next = tokens[i + 1];
    const before = prose.slice(0, token.index);
    const end = token.index + token[0].length;
    const { minutes, period, unit } = token.groups;
    // Rol por la palabra de salida o regreso más cercana dentro de la misma
    // oración, aunque haya otras palabras en medio: «la salida es a las 14:00».
    const clause = before.slice(Math.max(0, before.search(/[^.;!?]*$/)));
    const lastIndex = (re) => [...clause.matchAll(re)].at(-1)?.index ?? -1;
    const leaveAt = lastIndex(departureWord);
    const backAt = lastIndex(returningWord);
    const leaving = leaveAt >= 0 && leaveAt > backAt;
    const comingBack = backAt >= 0 && backAt > leaveAt;
    const explicit = minutes || period || cue.test(before) || leaving || comingBack;
    if (next && separator.test(prose.slice(end, next.index))) {
      const after = prose.slice(next.index + next[0].length);
      const quantity = measure.test(after) || (next.groups.unit && /^ de\b/.test(after));
      if (!explicit && !next.groups.minutes && !next.groups.period && quantity) {
        i++;
        continue;
      }
      // En «de 8 a 10 pm» el sufijo se aplica a ambos extremos.
      if (!start || clock(token.groups, next.groups.period) !== start || clock(next.groups) !== turnaround)
        return false;
      i++;
    } else {
      const after = prose.slice(end);
      const clockCue = cue.test(before) || /\b(?:las?|a las?)\s*$/.test(before);
      const span =
        Boolean(unit) &&
        !clockCue &&
        (/^\s*(?:sin|de sol|de luz|de caminata|de marcha|de viaje|de lluvia|seguidas|m[aá]s tarde|antes|despu[eé]s)\b/.test(
          after,
        ) ||
          /\b(?:durante|esperan|prev[eé]n|quedan|faltan|lleva|duran)\s*$/.test(before));
      const duration =
        /\b(?:en|durante|por|próximas|últimas|duración de|dentro de)\s*$/.test(before) ||
        (Boolean(unit) && !clockCue && /\bde\s*$/.test(before)) ||
        /^ de\b/.test(after) ||
        span ||
        token.groups.hour === "24";
      if (!explicit && (!unit || duration)) continue;
      const time = clock(token.groups);
      if (!start || (time !== start && time !== turnaround)) return false;
      if ((leaving && time !== start) || (comingBack && time !== turnaround)) return false;
    }
  }
  return true;
}
