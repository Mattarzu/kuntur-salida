// Filtro de pautas repetidas sobre el TEXTO COMPLETO. Lo usan el cliente
// (apps/salida/js/content.js) y el Worker (workers/gemini-proxy/schema.js).
// No depende de nada externo: cualquier cambio se copia igual en los dos lados.

const units = {
  cero: 0, un: 1, uno: 1, una: 1, dos: 2, tres: 3, cuatro: 4, cinco: 5, seis: 6, siete: 7,
  ocho: 8, nueve: 9, diez: 10, once: 11, doce: 12, trece: 13, catorce: 14, quince: 15,
  dieciseis: 16, diecisiete: 17, dieciocho: 18, diecinueve: 19, veinte: 20, veintiuno: 21,
  veintiun: 21, veintidos: 22, veintitres: 23, veinticuatro: 24, treinta: 30, cuarenta: 40,
  cincuenta: 50, sesenta: 60, setenta: 70, ochenta: 80, noventa: 90,
  zero: 0, one: 1, two: 2, three: 3, four: 4, five: 5, six: 6, seven: 7, eight: 8, nine: 9,
  ten: 10, eleven: 11, twelve: 12, thirteen: 13, fourteen: 14, fifteen: 15, sixteen: 16,
  seventeen: 17, eighteen: 18, nineteen: 19, twenty: 20, thirty: 30, forty: 40, fifty: 50,
  sixty: 60, seventy: 70, eighty: 80, ninety: 90,
};
const hundreds = {
  cien: 100, ciento: 100, doscientos: 200, doscientas: 200, trescientos: 300, trescientas: 300,
  cuatrocientos: 400, cuatrocientas: 400, quinientos: 500, quinientas: 500, seiscientos: 600,
  seiscientas: 600, setecientos: 700, setecientas: 700, ochocientos: 800, ochocientas: 800,
  novecientos: 900, novecientas: 900,
};
const numberWord = new RegExp(
  "\\b(?:(?:" + Object.keys(hundreds).join("|") + "|one hundred|two hundred|three hundred|four hundred|five hundred|six hundred|seven hundred|eight hundred|nine hundred|hundred)(?:\\s+(?:y\\s+|and\\s+)?(?:uno|una|un|dos|tres|cuatro|cinco|seis|siete|ocho|nueve|diez|once|doce|trece|catorce|quince|veinte|treinta|cuarenta|cincuenta|one|two|three|four|five|six|seven|eight|nine|ten|twenty|thirty|forty|fifty))?|mil|thousand|(?:" +
    Object.keys(units).sort((a, b) => b.length - a.length).join("|") +
    ")(?:\\s+(?:y|and)\\s+(?:uno|una|un|dos|tres|cuatro|cinco|seis|siete|ocho|nueve|one|two|three|four|five|six|seven|eight|nine))?)\\b",
  "g",
);
function wordsToNumbers(text) {
  return text.replace(numberWord, (phrase) => {
    const parts = phrase.split(/\s+/).filter((p) => p !== "y" && p !== "and");
    let total = 0;
    let matched = false;
    for (let i = 0; i < parts.length; i++) {
      const part = parts[i];
      if (part === "hundred" && i > 0 && units[parts[i - 1]] !== undefined) {
        total += units[parts[i - 1]] * 100;
        matched = true;
      } else if (hundreds[part] !== undefined) {
        total += hundreds[part];
        matched = true;
      } else if (part === "mil" || part === "thousand") {
        total = (total || 1) * 1000;
        matched = true;
      } else if (units[part] !== undefined) {
        // «four hundred» ya sumó el multiplicador en la vuelta siguiente.
        if (parts[i + 1] === "hundred") continue;
        total += units[part];
        matched = true;
      } else {
        return phrase;
      }
    }
    return matched ? String(total) : phrase;
  });
}

// Confusables: cirílico y griego que se ven como letras latinas.
const confusables = {
  а: "a", в: "b", е: "e", ё: "e", к: "k", м: "m", н: "h", о: "o", р: "p", с: "c", т: "t",
  у: "y", х: "x", і: "i", ј: "j", ѕ: "s", ԁ: "d", ԛ: "q", ԝ: "w", г: "r", п: "n", л: "l",
  А: "a", В: "b", Е: "e", К: "k", М: "m", Н: "h", О: "o", Р: "p", С: "c", Т: "t",
  У: "y", Х: "x", І: "i", Ј: "j",
  α: "a", β: "b", ε: "e", ι: "i", κ: "k", ν: "v", ο: "o", ρ: "p", τ: "t", υ: "u", χ: "x", γ: "g", λ: "l",
  Α: "a", Β: "b", Ε: "e", Ζ: "z", Η: "h", Ι: "i", Κ: "k", Μ: "m", Ν: "n", Ο: "o",
  Ρ: "p", Τ: "t", Υ: "y", Χ: "x",
};
const confusablePattern = new RegExp("[" + Object.keys(confusables).join("") + "]", "g");

function asciiDigit(ch) {
  let cp = ch.codePointAt(0);
  // Los dígitos decimales de cada sistema ocupan diez posiciones seguidas.
  for (let d = 0; d < 10; d++) {
    const prev = cp - d - 1;
    if (prev < 0 || !/\p{Nd}/u.test(String.fromCodePoint(prev))) return String(d);
  }
  return ch;
}

function foldText(value) {
  return String(value)
    .normalize("NFKC")
    .replace(/[\u00ad\u200b-\u200f\u202a-\u202e\u2060-\u2064\u2066-\u206f\ufeff]/g, "")
    .replace(/[\u2044\u2215\uff0f\u29f8\u1735]/g, "/")
    .replace(/\p{Nd}/gu, asciiDigit)
    .replace(confusablePattern, (ch) => confusables[ch]);
}

function normalizeIntake(value) {
  return wordsToNumbers(
    foldText(value)
      .normalize("NFKD")
      .toLowerCase()
      .replace(/[\p{M}\p{Cf}]/gu, "")
      .replace(/[\r\n]+/g, " . ")
      .replace(/[^\S ]+/g, " "),
  )
    .replace(/\bc\s*\/\s*(\d{1,2})\s*(?:h|hs|hrs)?\b/g, "cada $1 horas")
    .replace(/\b(?:x|cada|every)\s*(\d{1,2})\s*(?:h|hs|hrs)\b/g, "cada $1 horas")
    .replace(/\bx\s+(\d{1,2})\s+(horas?|hours?)\b/g, "cada $1 $2")
    .replace(/\b(\d+)\s+(?:por dia|al dia|a day|per day|daily|diarias?)\b/g, "$1 cada dia")
    .replace(/\b(?:por dia|al dia|per day|a day|daily)\b/g, "cada dia")
    .replace(/[\s\p{Pd}_]+/gu, " ");
}

// Repetición de la plantilla cerrada de hidratación (la misma de antes).
const templateRepeat =
  "(?:" +
  "(?:cada|every|each)\\s+\\d{1,2}\\s*(?:h|hs|hrs|horas?|hours?)" +
  "|(?:cada|every|each)\\s+(?:hora|hour)" +
  "|\\d{1,2}\\s+veces\\s+(?:cada\\s+dia|por\\s+dia|al\\s+dia)" +
  "|veces\\s+cada\\s+dia" +
  "|\\d{1,2}\\s+times\\s+(?:a|per)\\s+day" +
  "|(?:cada|every|each)\\s+dia" +
  "|c\\s*/\\s*\\d{1,2}" +
  "|x\\s+\\d{1,2}\\s*(?:h|hs|hrs|horas?|hours?)" +
  ")";

const hydrationVerbPhrase = "(?:toma|tomar|tome|bebe|beber|drink|take)";
const hydrationVolume =
  "(?:\\d+(?:[.,]\\d+)?\\s*(?:ml|cc|mililitros?|milliliters?|millilitres?|l|litros?|liters?|litres?)|medio\\s+litro|media\\s+litro|half\\s+(?:a\\s+)?(?:liter|litre)|1\\s+(?:litro|liter|litre))";
const hydrationDrink =
  "(?:agua|water|bebida\\s+isotonica|jugo|te|mate|caldo|juice|tea|sports\\s+drink)";
const hydrationAdjective = "(?:fria|frio|tibia|tibio|fresca|fresco|cold|warm)";
const hydrationCore =
  "(?:" + hydrationVerbPhrase + "\\s+)?" +
  "(" + hydrationVolume + ")\\s+(?:de|of)\\s+" + hydrationDrink +
  "(?:\\s+" + hydrationAdjective + ")?";
const hydrationSpan = new RegExp(
  "(?<![\\p{L}\\p{N}])(?:" +
    hydrationCore + "\\s+" + templateRepeat +
    "|" +
    templateRepeat + "\\s*,?\\s*" + hydrationCore +
  ")(?![\\p{L}\\p{N}])",
  "gu",
);

function isLargeVolume(amountText) {
  const m = amountText
    .trim()
    .match(/^(\d+(?:[.,]\d+)?|medio|media|half)\s*(ml|cc|mililitros?|milliliters?|millilitres?|l|litros?|liters?|litres?)$/i);
  if (!m) return false;
  const value = /^(?:medio|media|half)$/i.test(m[1]) ? 0.5 : Number(m[1].replace(",", "."));
  const unit = m[2].toLowerCase();
  const ml = /^(?:l|litro|litros|liter|liters|litre|litres)$/.test(unit) ? value * 1000 : value;
  return ml >= 100;
}

function spanVolumeIsLarge(span) {
  const m = span.match(new RegExp(hydrationVolume));
  if (!m) return false;
  const text = m[0];
  if (/^(?:medio|media)\s+litro$/.test(text) || /^half\s+/.test(text)) return true;
  return isLargeVolume(text);
}

// Detector amplio de repetición. Es un superconjunto del repeatTail anterior.
const numericWord =
  "(?:\\d+(?:[.,]\\d+)?|½|¼|¾|medi[oa]|half|mitad|cuart[oa]|un|uno|una|dos|tres|one|two|three)";
const repeatUnit =
  "(?:minutos?|minutes?|mins?|min|h|hs|hrs|horas?|hours?|dias?|days?|semanas?|weeks?|mes|meses|months?)";
const broadRepeat = new RegExp(
  [
    // «cada», «every» o «each» seguido de algo numérico o de una unidad.
    "\\b(?:cada|every|each)\\s+(?:" + numericWord + "|hora|hour|dia|day|semana|week|mes|month|other|" + repeatUnit + ")",
    "\\bcada\\s+(?:vez|comida)\\b",
    "\\b(?:con|antes\\s+de)\\s+cada\\s+comida\\b",
    // veces, Nx, x/día, por día, al día, /día, diario.
    "\\bveces\\b",
    "\\b\\d+\\s*x\\b",
    "\\bx\\s*\\d+\\s*(?:h|hs|hrs|horas?|hours?)\\b",
    "\\bx\\s*/?\\s*(?:dia|day)\\b",
    "/\\s*(?:dia|day)\\b",
    "\\b(?:por|al)\\s+dia\\b",
    "\\bdiari[oa]s?\\b",
    "\\bdaily\\b",
    "\\b(?:twice|thrice)\\b",
    "\\btimes\\s+(?:a|per)\\s+day\\b",
    "\\bq\\s*\\d+\\s*h\\b",
    "\\b(?:bid|tid|qid|qd|qod|prn)\\b",
    "\\bhourly\\b",
    "\\bpor\\s+hora\\b",
    "\\bsemanal(?:mente)?\\b",
    "\\bweekly\\b",
    "\\bmensual(?:mente)?\\b",
    "\\bmonthly\\b",
    "\\bthen\\s+repeat\\b",
    "\\brepetir\\b",
    "\\brepeat\\s+(?:after|every|in)\\b",
    "\\b\\d+(?:[.,]\\d+)?\\s*(?:ml|cc|mg|g)?\\s*/\\s*\\d+\\s*(?:h|hs|hrs|horas?|hours?)\\b",
    "\\bfrecuencia\\s*:",
    "\\bfrequency\\s*:",
    "\\bq\\.?\\s*i\\.?\\s*d\\.?\\b",
    "\\bnightly\\b",
    "\\b(?:b|t)\\.?\\s*i\\.?\\s*d\\.?\\b",
    "\\bc\\s*/\\s*\\d",
    // mañana y noche, y horarios repetidos.
    "\\bmanana\\s+y\\s+(?:por\\s+la\\s+)?noche\\b",
    "\\bpor\\s+la\\s+manana\\b[^.]*\\bpor\\s+la\\s+noche\\b",
    "\\b(?:morning|night)\\b[^.]*\\b(?:morning|night)\\b",
    "\\bdia\\s+por\\s+medio\\b",
    "\\b(?:a\\s+la|por\\s+la|en\\s+la)\\s+manana\\b[^.]*\\b(?:mediodia|noche|cena)\\b",
    "\\bdesayuno\\b[^.]*\\bcena\\b",
    "\\bevery\\s+other\\s+day\\b",
    "\\bhorarios?\\s*:",
    "\\ba\\s+las\\s+\\d{1,2}\\b[^.]*\\ba\\s+las\\s+\\d{1,2}\\b",
  ].join("|"),
  "g",
);

const quantityAnywhere =
  /\p{N}|[½¼¾⅓⅔⅛]|\b(?:medi[oa]s?|half|halves|mitad(?:es)?|cuart[oa]s?|quarters?|terci[oa]s?|thirds?|gotas?|drops?|sobres?|sachets?|cucharad(?:a|as|ita|itas)|cucharas?|spoons?|teaspoons?|tablespoons?|cda|cdita|tsp|medidas?|unidades?|units?|comprimidos?|capsulas?|tabletas?|tablets?|sorbos?|tragos?|puffs?|ampollas?|parches?|aplicaci(?:on|ones)|inhalaci(?:on|ones))\b/u;

const intakeAmount =
  /\b\d+(?:[.,]\d+)?\s*(?:ml|mls|mlts|cc|mg|mcg|ug|g|gr|gramos?|mililitros?|gotas?|drops?|sobres?|sachets?|comprimidos?|capsulas?|tabletas?|puffs?|unidades|units?|cucharad\w*|cda|cdita|tsp)\b|\b(?:gotas?|drops?|sobres?|sachets?|comprimidos?|capsulas?|tabletas?|tablets?|puffs?|ampollas?|cucharad\w*|jarabe|syrup|polvo|powder|sobre)\b|[½¼¾]\s*(?:ml|cc|g)\b/u;


// Invariante principal: una cantidad con unidad de toma bloquea, haya o no
// repetición. Solo se permite un volumen grande de agua o bebida común, o
// comida en gramos desde 100 g, y solo si no hay otra cantidad de toma en el texto.
const intakeUnit =
  "(?:" +
  "m\\s*l|ml|mls|mlts|c\.?\\s*c\.?|cc|mg|mcg|ug|µg|μg|u\.?\\s*i\.?|ui|i\.?\\s*u\.?|iu|" +
  "mililitros?|milliliters?|millilitres?|miligramos?|milligrams?|microgramos?|micrograms?|" +
  "gramos?|grams?|gr|g|" +
  "l|litros?|liters?|litres?|" +
  "gotas?|drops?|gotitas?|" +
  "comprimidos?|comp|pastillas?|pills?|capsulas?|capsules?|caps|tabletas?|tablets?|tabs?|" +
  "puffs?|sprays?|inhalaci(?:on|ones)|inhalations?|" +
  "sobres?|sachets?|" +
  "cucharadas?|cucharaditas?|cucharas?|cdas?|cditas?|tsp|tbsp|spoons?|teaspoons?|tablespoons?|" +
  "ampollas?|ampoules?|ampules?|amps?|parches?|patch(?:es)?|supositorios?|suppositor(?:y|ies)|ovulos?|" +
  "unidad(?:es)?|units?|medidas?|aplicaci(?:on|ones)|applications?" +
  ")";
const intakeQty = "(?:\\d+(?:[.,]\\d+)?|½|¼|¾|medi[oa]|half)";
const intakePattern = new RegExp(
  "(?<![\\p{L}\\p{N}])" + "(?:" + intakeQty + "\\s*(?:an?\\s+)?|an?\\s+)" + "(?:(?:de|of)\\s+)?" + intakeUnit + "\\.?(?![\\p{L}])",
  "gu",
);
const bareIntakeForm =
  /\b(?:comprimidos?|pastillas?|pills?|capsulas?|capsules?|tabletas?|tablets?|puffs?|supositorios?|ovulos?|ampollas?|sobres?|sachets?)\b/u;

const drinkAfter = new RegExp(
  "^\\s*(?:de|of)\\s+" + hydrationDrink + "\\b",
);
const foodAfter =
  /^\s*(?:de\s+)?(?:frutos?\s+secos|frutos?|frutas?|comida|alimentos?|nueces|chocolate|pan|quesos?|galletas?|barritas?|food|fruit|nuts|cheese|bread)\b/;

function volumeMl(amountText) {
  const m = amountText.trim().match(/^(\d+(?:[.,]\d+)?|medio|media|half|an?)(?:\s+an?)?\s*([a-zµμ]+)\.?$/i);
  if (!m) return null;
  const value = /^(?:medio|media|half)$/i.test(m[1]) ? 0.5 : /^(?:a|an)$/i.test(m[1]) ? 1 : Number(m[1].replace(",", "."));
  const unit = m[2].toLowerCase();
  if (/^(?:l|litro|litros|liter|liters|litre|litres)$/.test(unit)) return value * 1000;
  if (/^(?:ml|mls|mlts|cc|mililitros?|milliliters?|millilitres?)$/.test(unit)) return value;
  return null;
}

function gramsOf(amountText) {
  const m = amountText.trim().match(/^(\d+(?:[.,]\d+)?)\s*(g|gr|gramos?|grams?)\.?$/i);
  if (!m) return null;
  return Number(m[1].replace(",", "."));
}

function hasIntakeAmount(text) {
  let allowed = 0;
  for (const m of text.matchAll(intakePattern)) {
    const after = text.slice(m.index + m[0].length);
    const ml = volumeMl(m[0]);
    if (ml !== null && ml >= 100 && drinkAfter.test(after)) {
      allowed++;
      continue;
    }
    const g = gramsOf(m[0]);
    if (g !== null && g >= 100 && foodAfter.test(after)) {
      allowed++;
      continue;
    }
    return true;
  }
  if (allowed && bareIntakeForm.test(text.replace(intakePattern, " "))) return true;
  return false;
}

function stripRepeats(text) {
  return text.replace(broadRepeat, " ");
}

function hasOriginalIntakeSignal(value) {
  const text = normalizeIntake(value)
    .replace(
      /\bgotas?\s+de\s+(?:lluvia|agua|rocio|condensacion)\b/g,
      " ",
    )
    // Un identificador hexadecimal (los id de llamada del Worker) no es una cantidad.
    .replace(
      /\b(?:call\s+)?[0-9a-f]{8}\s+[0-9a-f]{4}\s+[0-9a-f]{4}\s+[0-9a-f]{4}\s+[0-9a-f]{12}\b/g,
      " ",
    );
  let foundTemplate = false;
  const rest = text.replace(hydrationSpan, (span) => {
    if (!spanVolumeIsLarge(span)) return span;
    foundTemplate = true;
    return " ";
  });
  if (hasIntakeAmount(text)) return true;
  if (/\d+(?:[.,]\d+)?\s*\/\s*\d+\s*(?:h|hs|hrs|horas?|hours?)\b/.test(text)) return true;
  const repeats = rest.match(broadRepeat);
  if (repeats && quantityAnywhere.test(stripRepeats(rest))) return true;
  if (foundTemplate && intakeAmount.test(rest)) return true;
  return false;
}

// Excepción cerrada para descripciones de montaña. Solo se consulta cuando el
// filtro original rechaza el texto. Todas las partes deben ser descripciones
// conocidas; cualquier palabra o número ajeno conserva el bloqueo.
const weatherVocabulary = new Set((
  "a al con de del el la las los en y o e se por para durante desde hasta entre sin sobre " +
  "hay habra sera seran estara estaran es son puede pueden posible posibles espera esperan esperarse " +
  "previsto prevista previstos previstas pronostico pronostica informe salida tiempo clima condiciones " +
  "dia dias jornada manana tarde noche mediodia madrugada amanecer atardecer hoy " +
  "sol soleado soleada soleados soleadas cielo cielos despejado despejada despejados despejadas " +
  "nublado nublada nublados nubladas nubosidad nubes nube parcial parcialmente " +
  "tormenta tormentas chaparron chaparrones lluvia lluvias llovizna lloviznas nieve nevada nevadas granizo " +
  "brisa brisas viento vientos rafaga rafagas racha rachas calma " +
  "frente frio fria frios frias calido calida calor caluroso calurosa fresco fresca " +
  "suave suaves fuerte fuertes moderado moderada moderados moderadas leve leves intenso intensa " +
  "niebla neblina humedad visibilidad buena bueno mala bajo baja altas alta alto " +
  "temperatura temperaturas minima minimas maxima maximas probabilidad precipitacion " +
  "zona altura cumbre cumbres filo valle sendero ruta montana terreno " +
  "mejora mejorara empeora empeorara aumenta aumentara bajara cae caera " +
  "tambien luego antes despues toda todo caminata recorrido marcha ascenso descenso subida descanso " +
  "the on in at and with of for expected will be is are there it during " +
  "morning night afternoon evening day today forecast sun sunny clear cloudy clouds cloud " +
  "storm storms rain rainy wind winds windy breeze light strong mild cold warm hot calm fog snow"
).split(" "));

const outingNumber = "[-+]?\\d{1,4}(?:[.,]\\d{1,2})?";
const outingWeatherUnit =
  "(?:km\\s*\\/\\s*h|kmh|km|msnm|metros?|meters?|cm|mm|hpa|°\\s*c|°|grados?|degrees?|mph|m|%|horas?|hours?|minutos?|minutes?|personas?|people)";
const outingMeasure = new RegExp(
  "(?<![\\p{L}\\p{N}.,/+\\-])" + outingNumber +
    "(?:\\s*(?:a|y|to|-)\\s*" + outingNumber + ")?" +
    "\\s*" + outingWeatherUnit + "(?![\\p{L}\\p{N}/])",
  "gu",
);
const outingDate =
  /(?<![\p{L}\p{N}./+\-])(?:(?<y>20\d{2})-(?<m>\d{2})-(?<d>\d{2})|(?<d2>\d{1,2})\/(?<m2>\d{1,2})\/(?<y2>20\d{2}))(?![\p{L}\p{N}/\-]|\.\d)/gu;

function isOutingForecast(sentence) {
  let recognized = false;
  let invalid = false;
  let rest = sentence.replace(outingDate, (...args) => {
    const groups = args[args.length - 1];
    const y = Number(groups.y ?? groups.y2);
    const m = Number(groups.m ?? groups.m2);
    const d = Number(groups.d ?? groups.d2);
    const date = new Date(Date.UTC(y, m - 1, d));
    if (date.getUTCFullYear() !== y || date.getUTCMonth() !== m - 1 || date.getUTCDate() !== d) invalid = true;
    recognized = true;
    return " ";
  });
  rest = rest.replace(outingMeasure, () => {
    recognized = true;
    return " ";
  });
  rest = rest.replace(
    /\b(?:un|una) (?=(?:brisa|frente|tormenta|lluvia|llovizna|nevada|neblina|nube|rafaga|dia|jornada|viento|noche|manana|tarde)\b)/g,
    "",
  );
  rest = rest.replace(/\ban? (?=(?:breeze|front|storm|rain|morning|night|cloudy|clear|cold)\b)/g, "");
  rest = rest.replace(/[,:]/g, " ").trim();
  const words = rest ? rest.split(/\s+/) : [];
  if (!recognized && !words.length) return false;
  return !invalid && words.every((word) => weatherVocabulary.has(word));
}

const outingLiters = "(?<qty>\\d{1,3}(?:[.,]\\d{1,3})?|un|una|dos|tres|cuatro|cinco|medio|one|two|three)\\s*(?:l|litros?|liters?|litres?)";
const outingWater = "(?: (?:de|of) (?:agua|water)(?: (?:fria|fresca|potable|cold|fresh))?)?";
const outingPerPerson = "(?: (?:por persona|para la salida|para la caminata|para la jornada|per person))?";
const outingEquipment = [
  ["^", "(?:lleva|lleven|llevar|carga|carguen|cargar|prepara|preparar|bring|carry) (?:(?:al menos|aproximadamente|unos|at least|about) )?", outingLiters, outingWater, outingPerPerson, "$"],
  ["^", "(?:(?:lleva|lleven|llevar|usa|usen|usar|prepara|bring|carry|use) )?(?:(?:una|un|la|el|a|an|the) )?(?:mochila|mochilas|botella|botellas|termo|termos|cantimplora|cantimploras|bidon|bidones|reservorio|backpack|bottle) (?:de|es de|con capacidad de|tiene capacidad de|tiene|tiene una capacidad de|of) ", outingLiters, "(?: de capacidad| recomendad[oa]| con cubremochila)?", outingPerPerson, "$"],
  ["^", "(?:capacidad|agua|water|capacity)(?: de|:) ", outingLiters, outingWater, "$"],
].map((parts) => new RegExp(parts.join(""), "u"));
const outingNamedLiters = { un: 1, una: 1, dos: 2, tres: 3, cuatro: 4, cinco: 5, medio: 0.5, one: 1, two: 2, three: 3 };

const outingOtherGear = [
  /^(?:tomar|toma|tomen) (?:(?:una|unas|las|algunas) )?medidas? de (?:precaucion|seguridad)(?: (?:antes de salir|antes de cruzar(?: el (?:arroyo|rio))?|al cruzar(?: el (?:arroyo|rio))?|durante la caminata|durante la salida|por el viento|por el frio))?$/,
  /^(?:lleva|lleven|llevar) (?:una cuchara|(?:[1-9]|un|una|dos|tres) (?:sobres? de (?:te|sopa)|unidades? de la carpa))$/,
  /^(?:[1-9]|un|una|dos|tres) sobres? de (?:te|sopa)$/,
];

function isOutingClause(clause) {
  for (const pattern of outingEquipment) {
    const match = clause.match(pattern);
    if (match) {
      const q = match.groups.qty;
      const value = Object.hasOwn(outingNamedLiters, q) ? outingNamedLiters[q] : Number(q.replace(",", "."));
      return value >= 0.1;
    }
  }
  return outingOtherGear.some((pattern) => pattern.test(clause));
}

function collapsePautaSeparators(text) {
  return text
    .replace(/[!?;\r\n]+/g, " ")
    .replace(/(?<!\d)\.|\.(?!\d)/g, " ")
    .replace(/(?<!\d),|,(?!\d)/g, " ")
    .replace(/(?<!\d):|:(?!\d)/g, " ")
    .replace(/\s+/g, " ")
    .trim();
}

function hasOutingQuantity(text) {
  if (/\p{N}/u.test(text) || /[½¼¾⅓⅔⅛]/u.test(text)) return true;
  // «medio» no pasa por wordsToNumbers: sin esto, «medio litro, por día»
  // se parte y cada trozo parece una salida segura.
  if (/\b(?:medi[oa]s?|half|halves)\b/u.test(text)) return true;
  const numbered = wordsToNumbers(text);
  return numbered !== text && /\p{N}/u.test(numbered);
}

function hasRepeatCue(text) {
  broadRepeat.lastIndex = 0;
  const found = broadRepeat.test(text);
  broadRepeat.lastIndex = 0;
  if (found) return true;
  const normalized = normalizeIntake(text);
  if (normalized === text) return false;
  broadRepeat.lastIndex = 0;
  const again = broadRepeat.test(normalized);
  broadRepeat.lastIndex = 0;
  return again;
}

function isSafeOutingText(value) {
  if (typeof value !== "string" || value.length > 1800) return false;
  const text = foldText(value)
    .normalize("NFKD")
    .toLowerCase()
    .replace(/[\p{M}\p{Cf}]/gu, "")
    .replace(/−/g, "-");
  const sentences = text.split(/(?<!\d)\.|\.(?!\d)|[!?;\r\n]+/u);
  let count = 0;
  for (const sentence of sentences) {
    const s = sentence.trim().replace(/\s+/g, " ");
    if (!s) continue;
    count++;
    if (isOutingClause(s) || isOutingForecast(s)) continue;
    const clauses = s.split(/(?<!\d),|,(?!\d)|:/u).map((part) => part.trim()).filter(Boolean);
    if (clauses.length < 2) return false;
    if (!clauses.every((part) => isOutingClause(part) || isOutingForecast(part))) return false;
  }
  if (count === 0) return false;
  // `, . ; :` y el salto de línea continúan la pauta: no pueden separar la
  // cantidad de la repetición para que cada trozo parezca una salida segura.
  if (hasOutingQuantity(text) && hasRepeatCue(text)) {
    const whole = collapsePautaSeparators(text);
    return isOutingClause(whole) || isOutingForecast(whole);
  }
  return true;
}

function hasRepeatedIntake(value) {
  if (!hasOriginalIntakeSignal(value)) return false;
  return !isSafeOutingText(value);
}

export { foldText, normalizeIntake, wordsToNumbers, hasRepeatedIntake, isSafeOutingText };
