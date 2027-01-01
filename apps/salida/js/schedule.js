// Los números sin minutos también pueden ser medidas. Interpretarlos como
// horas solo con una indicación horaria o dentro de un rango sin unidades.
const candidate =
  /(?<!\d)(?<hour>\d{1,2})(?:\s*:\s*(?<minutes>\d+))?(?:\s*(?:(?<period>[ap])\.?\s*m\b\.?|(?<unit>hs?|hrs?|horas?)\b))?(?!\d)/g;
const measure =
  /^(?:[.,]\d+)?\s*(?:[°º%]|(?:mm|cm|m|km|hpa|mb|j|grados?|metros?|kilómetros?|milímetros?|minutos?|litros?|nudos?)\b)/;
const cue = /\b(?:las?|hora|horario|ventana(?: segura)?)\s*:?\s*$/;
const separator = /^\s*(?:[-–—−]|(?:a|hasta|y|al)\s*(?:las?\s+)?)\s*$/;
// Admite adjetivos entre el verbo y la hora: «salida recomendada a las 22:00».
const departure =
  /\b(?:salir|sal[ií]|salga|salida|partir|part[ií]|partida|inicio|arranc(?:ar|[aá]))(?:\s+(?:recomendada|prevista|sugerida|estimada|ideal|segura|programada|planeada))?(?: a)?(?: las?)?[ :] *$/;
const returning =
  /\b(?:regresar|regres[aá]|regreso|volver|volv[eé]|vuelva|retorno|retorn(?:ar|[aá])|vuelta)(?:\s+(?:recomendado|recomendada|previsto|prevista|sugerido|sugerida|estimado|estimada|ideal|seguro|segura|programado|programada|planeado|planeada))?(?: a)?(?: las?)?[ :] *$/;
const iso = /\d{4}-\d{2}-\d{2}/g;

// También se reciben horas dictadas, en especial en readAloud.
const words = (
  "cero una dos tres cuatro cinco seis siete ocho nueve diez once doce trece catorce quince " +
  "dieciseis diecisiete dieciocho diecinueve veinte veintiuna veintidos veintitres"
).split(" ");
const wordValue = new Map(words.map((word, i) => [word, i]));
wordValue.set("un", 1);
wordValue.set("dieciséis", 16);
wordValue.set("veintidós", 22);
wordValue.set("veintitrés", 23);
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
    .replace(/\b(\d{1,2})\s+y\s+media\b/g, "$1:30")
    .replace(/\b(\d{1,2})\s+y\s+cuarto\b/g, "$1:15")
    .replace(/\b(\d{1,2})\s+menos\s+cuarto\b/g, (_, hour) =>
      String((Number(hour) + 23) % 24) + ":45",
    )
    .replace(
      /(\d)(?: h(?:s|oras?)?)? de la (mañana|madrugada|tarde|noche)\b/g,
      (_, digit, part) => digit + (["mañana", "madrugada"].includes(part) ? " am" : " pm"),
    );
  const tokens = [...prose.matchAll(candidate)];
  for (let i = 0; i < tokens.length; i++) {
    const token = tokens[i];
    const next = tokens[i + 1];
    const before = prose.slice(0, token.index);
    const end = token.index + token[0].length;
    const { minutes, period, unit } = token.groups;
    const leaving = departure.test(before);
    const comingBack = returning.test(before);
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
