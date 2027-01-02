// Filtro local de mejor esfuerzo para todos los proveedores. Extiende los
// patrones del Worker sin enviarle las respuestas de BYOK.
const healthTerms = [
  /\b(?:pacientes?|patients?|enferm[oa]s?|patolog\w*|patholog\w*|padecimientos?|dolencias?)\b/,
  /\b(?:(?:hiper|hipo|hyper|hypo)tens\w*|tension arterial|presion sanguinea|arterial pressure)\b/,
  /\b(?:(?:hiper|hipo|hyper|hypo)?(?:glucemia|glicemia|glyc[ae]?emia)\w*|glucosa|blood (?:glucose|sugar))\b/,
  /\b(?:cardiac\w*|cardiovascular\w*|arritmia\w*|infartos?|infeccion\w*|infection\w*|alerg\w*|allerg\w*)\b/,
  /\b(?:medic(?:[ao]\w*|in\w*|s)?|clinic\w*|doctor\w*|hospital\w*|salud|health\w*)\b/,
  /\b(?:diagnos\w*|tratamiento\w*|treatment\w*|enfermedad\w*|illness\w*|disease\w*)\b/,
  /\b(?:(?:fisio|quimio)?terap\w*|(?:physio|chemo)?therap\w*|rehab(?:ilit\w*)?)\b/,
  /\b(?:(?:k|qu)inesiolog\w*|tend[io]nitis|ligament\w*|torn|desgarr\w*|rotura de tendon)\b/,
  /\b(?:mri|rmn|resonancias?|magnetic resonance|radiograf\w*|radiograph\w*|rayos x|x[- ]?rays?)\b/,
  /\b(?:cirugi\w*|cirujan\w*|quirurg\w*|surgery|surgeries|surgical|surgeons?)\b/,
  /\b(?:psiq\w*|psico\w*|psych\w*|ansiedad|anxiety|panico|panic|suicid\w*)\b/,
  // Depresión e insolación también describen el terreno o el clima.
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
  /\b(?:neumon\w*|pneumon\w*|bronquit\w*|bronchit\w*|gripe|influenza|flu|covid\w*|amigdalitis|otitis|sinusitis|gastroenteritis|apendicitis|trombosis|thrombosis|embolia|acv|derrame cerebral|stroke|convulsi\w*|seizure\w*|epilep\w*)\b/,
  /\b(?:ecograf\w*|ultrasound|tomograf\w*|tac|ct scan|analisis de (?:sangre|orina)|blood test|biopsia|biopsy)\b/,
  /\b(?:presenta|padece|sufre|tiene) (?:una |un )?(?:cuadro|afeccion|infeccion|enfermedad)\b/,
  /\b(?:frecuencia cardiaca|heart rate|primeros auxilios|first aid|botiquin\w*)\b/,
  /\b(?:anemia|anaemia|angina|cancer|tumor\w*|leucemia|hepatitis|meningitis|artritis|artrosis|gastritis|ulcera\w*|migran\w*|jaqueca\w*)\b/,
  /\b(?:amoxicil\w*|amoxicillin|azitromic\w*|penicil\w*|ibuprofeno|omeprazol\w*|loratad\w*|salbutamol|corticoide\w*|antibiotics?)\b/,
  /\b(?:tom[ae]|tomar|tome|tomen|take|taking)\s+(?:un[ao]?\s+|la\s+|el\s+|your\s+)?(?:medicacion|medicamento\w*|remedio\w*|pastilla\w*|antibiotico\w*|\w*(?:cilina|micina|ciclina))\b/,
  // Capa 1: pautas y formas farmacéuticas, sin nombrar el fármaco.
  /\d\s*(?:mg|mcg|ug|miligramos?|microgramos?)\b/,
  /\b(?:comprimidos?|capsulas?|tabletas?|grageas?|jarabes?|ampollas?|puffs?|inhalaci(?:on|ones)|supositorios?|posologia|dosificacion)\b/,
  /\b(?:tablets?|capsules?|syrups?|drops of medicine)\b/,
  /\b\d+\s+gotas?\b|\bgotas?\s+(?:cada|de\s+(?:solucion|medicamento|colirio))|\b(?:tomar|tome|toma|tomar)\s+(?:\w+\s+){0,2}gotas\b/,
  // Capa 2: fármacos frecuentes, incluidos los de montaña.
  /\b(?:acetazolamid[ae]|diamox|dexametasona|dexamethasone|diclofenac[oa]?|naproxen[oa]?|ketorolac[oa]?|dipirona|metamizol|cefalexina|cephalexin|ibuprofen[oa]?|paracetamol|acetaminofen|acetaminophen|aspirin[ae]?|acido acetilsalicilico|nifedipin[ae]|sildenafil[oa]?|tadalafil[oa]?|prednisona|prednisone|ondansetron|metoclopramida|loperamida|dimenhidrinato|clorfeniramina|loratadin[ae]|cetirizina|salbutamol|budesonida|omeprazol|ranitidina|tramadol|ketoprofeno|meloxicam|clonixinato|ergotamina|sumatriptan|azitromicin[ae]|ciprofloxacina|eritromicina|doxiciclina|amoxicillin|penicillin|insulin[ae]?)\b/,
];

// Toma, ronda 3. Se normaliza el texto completo antes de evaluarlo:
// números en letras a cifras, sin tildes, y «c/N», «x N horas» y «por día»
// como pautas de repetición. Luego se evalúa el texto entero, no oración por
// oración: un verbo de toma en cualquier lugar junto a una cantidad o una
// pauta repetida en cualquier lugar se bloquea, salvo que cada verbo de toma
// tenga por objeto agua, bebida, comida u otro objeto cotidiano de montaña.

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

function normalizeIntake(value) {
  return wordsToNumbers(
    value
      .normalize("NFKD")
      .toLowerCase()
      .replace(/[\p{M}\p{Cf}]/gu, "")
      .replace(/[\r\n]+/g, " ; ")
      .replace(/[^\S ]+/g, " "),
  )
    .replace(/\bc\s*\/\s*(\d{1,2})\s*(?:h|hs|hrs)?\b/g, "cada $1 horas")
    .replace(/\b(?:x|cada|every)\s*(\d{1,2})\s*(?:h|hs|hrs)\b/g, "cada $1 horas")
    .replace(/\bx\s+(\d{1,2})\s+(horas?|hours?)\b/g, "cada $1 $2")
    .replace(/\b(\d+)\s+(?:por dia|al dia|a day|per day|daily|diarias?)\b/g, "$1 cada dia")
    .replace(/\b(?:por dia|al dia|per day|a day|daily)\b/g, "cada dia")
    .replace(/[\s\p{Pd}_]+/gu, " ");
}

const repeat =
  /\b(?:cada|every|each)\s+(?:\d{1,2}|dia)\s*(?:h|hs|hrs|horas?|hours?)?\b|\bpor la (?:manana|tarde|noche)\b[^.]*\bpor la (?:manana|tarde|noche)\b|\b(?:morning|night)\b[^.]*\b(?:morning|night)\b/;
const quantity =
  /(?:\d|\b(?:medio|media|half)\b)\s*(?:ml|cc|g|gr|gramos?|mililitros?|grams?)?\b/;
const unitStrength =
  /\d\s*(?:mg|mcg|ug|miligramos?|microgramos?|milligrams?)\b|\b(?:medio|media|half)\s+(?:\d+\s+)?(?:gramos?|grams?|g)\b(?!\s+(?:de\s+)?(?:agua|frutos?|frutas?|comida|alimentos?|nueces|chocolate|pan|queso|food|fruit|nuts)\b)/;

const intakeVerb =
  /\b(?:tom(?:ar|a|e|en|an|es|amos|ando|andolo|andola|alo|ala|arlo|arla|enlo|enla|elo|ela|ate|ense)|inger(?:ir|i|is|e|a|an|ilo|ila|ido)|ingier\w*|ingiriendo|administr(?:ar|a|e|en|an|ando|arlo|arla|alo|ala)|trag(?:ar|a|ue|uen|ando|alo|ala)|mastic(?:ar|a|que|ando)|consum(?:ir|i|e|en|a|iendo)|take|taking|takes|taken|ingest(?:ing)?|administer(?:ing)?|swallow(?:s|ed|ing)?|chew(?:s|ed|ing)?)\b/g;
// Verbos de uso o aplicación: solo cuentan como toma si su objeto son unidades,
// gotas u otra forma de administración.
const applyVerb =
  /\b(?:us(?:ar|a|e|en|an|ando|alo|ala)|aplic(?:ar|a|que|quen|ando|ate)|inyect(?:ar|a|e|en|ando|ate)|use|using|apply|applying|inject(?:ing)?)\b/g;
const applyObject =
  /^\s+(?:(?:\d+|medio|media|un|una|unos|unas|el|la|los|las|a|an|the|some)\s+){0,3}(?:unidades?|units?|gotas?|drops?|comprimidos?|capsulas?|tabletas?|puffs?|ui)\b/;
// Objetos cotidianos: agua, bebidas, comida, y acciones de montaña como
// tomar una foto o un sendero. Si el verbo de toma tiene uno de estos
// objetos, no cuenta como toma.
const ordinaryObject =
  /^\s+(?:(?:unos?|unas?|al|menos|aproximadamente|solo|cerca|entre|\d+[.,]?\d*|medio|media|l|litros?|ml|cc|mililitros?|milliliters?|millilitres?|g|gr|gramos?|sorbos?|tragos?|bocados?|puñados?|punados?|minutos?|minutes?|min|de|del|el|la|los|las|un|una|a|an|the|of|some)\s+){0,8}(?:agua|liquidos?|bebidas?|frutos?|frutas?|comida|alimentos?|caldo|te|mate|jugos?|cafe|coffee|nueces|chocolate|galletas?|barritas?|quesos?|cheese|pan|bread|frutos secos|sendero|camino|ruta|desvio|bifurcacion|foto\w*|precaucion\w*|descanso\w*|decision\w*|nota\w*|bateria\w*|energia|abrigo|linterna|mapa|baston\w*|water|fluids?|drinks?|food|snacks?|trail|path|route|photo\w*|break|pictures?)\b/;
const ordinaryFood =
  /^\s*(?:de\s+)?(?:agua|liquidos?|bebidas?|frutos?|frutas?|comida|alimentos?|caldo|te|mate|jugos?|cafe|coffee|nueces|chocolate|quesos?|cheese|pan|bread|water|fluids?|drinks?|food|snacks?)\b/;
const amountUnit = /\d+(?:[.,]\d+)?\s*(?:ml|cc|g|gr|gramos?|mililitros?)\b/g;

const volumeAmount =
  /^\s+(?:\d+(?:[.,]\d+)?|medio|media)\s*(?:ml|cc|mililitros?|milliliters?|millilitres?|l|litros?|liters?|litres?)\b/;

function clauseOf(text, index) {
  let start = 0;
  let end = text.length;
  for (const sep of text.matchAll(new RegExp(clauseSplit.source, "g"))) {
    if (sep.index + sep[0].length <= index) start = sep.index + sep[0].length;
    else {
      end = sep.index;
      break;
    }
  }
  return text.slice(start, end);
}

function intakeVerbsAreOrdinary(text) {
  let found = false;
  for (const verb of text.matchAll(intakeVerb)) {
    found = true;
    const rest = text.slice(verb.index + verb[0].length);
    // «tomar 500 ml de agua cada 2 horas»: la bebida tiene que ser el objeto
    // inmediato de una cantidad de volumen de al menos 100 ml (o 0,1 l).
    // «con agua» o una bebida en otro lugar de la cláusula no alcanzan.
    const volume = rest.match(volumeAmount);
    if (volume && isLargeVolume(volume[0]) && immediateDrink.test(rest.slice(volume[0].length))) continue;
    const ordinary = rest.match(ordinaryObject);
    if (!ordinary) return false;
    const remaining = rest.slice(ordinary[0].length);
    for (const amount of remaining.matchAll(amountUnit)) {
      const after = remaining.slice(amount.index + amount[0].length);
      if (!ordinaryFood.test(after)) return false;
    }
  }
  return found;
}

// Ronda 4: reglas por familia, conservadoras (ante la duda, se bloquea).
//
// Familia «pauta repetida»: una cantidad seguida de una repetición («2 cada 6
// horas», «2 every 6 hours», «2 c/8», «2 x 8 horas», «2 veces al día», «2 por
// día») se bloquea por sí sola, con o sin verbo y con o sin unidad. Única
// excepción: la cantidad lleva unidad de volumen de al menos 100 ml (o 0,1 l
// en adelante) y la bebida es su OBJETO INMEDIATO («500 ml de agua cada 2
// horas», «medio litro de agua cada hora»). Una pauta repetida con comida en
// gramos, con volúmenes chicos, con sorbos o con la bebida en otro lugar de la
// cláusula («5 ml con agua cada 8 horas») se bloquea siempre.
const clauseSplit = /[.;!?¡¿\n]+|\b(?:ademas|tambien|luego|despues|aparte|also|then)\b/;
const volumeUnit = "(?:ml|cc|mililitros?|milliliters?|millilitres?|l|litros?|liters?|litres?)";
const massUnit = "(?:g|gr|gramos?|grams?)";
const drinkObject =
  /\b(?:agua|aguas|bebidas?|liquidos?|te|mate|jugos?|cafe|caldo|gaseosa|isotonic\w*|water|drinks?|fluids?|juice|coffee|tea)\b/;
const repeatTail =
  "(?:(?:cada|every|each)\\s+(?:\\d{1,2}|dia)(?:\\s*(?:h|hs|hrs|horas?|hours?))?|\\d{1,2}\\s+veces\\s+(?:cada\\s+dia|por\\s+dia|al\\s+dia)|veces\\s+cada\\s+dia|cada\\s+dia|cada\\s+hora|every\\s+hour|each\\s+hour)";
const repeatedIntake = new RegExp(
  "(?:(\\d+(?:[.,]\\d+)?|medio|media|half)\\s*(" + volumeUnit + "|" + massUnit +
    "|unidades?|units?|gotas?|drops?|comprimidos?|capsulas?|tabletas?|sorbos?|tragos?)?\\b\\s*(?:(?:de|of)\\s+)?([^\\d]*?))\\b" +
    repeatTail + "\\b",
  "g",
);
const bareRepeat = /\bc\s*\/\s*\d|\bx\s+\d{1,2}\s*(?:h|hs|hrs|horas?|hours?)\b/;

// Bebida como objeto inmediato de la cantidad: «de agua», «of water» o «agua».
const immediateDrink = new RegExp(
  "^\\s*(?:(?:de|of)\\s+)?(?:" + drinkObject.source.replace(/^\\b/, "").replace(/\\b$/, "") + ")\\b",
);

// Volumen grande: al menos 100 ml/cc o al menos 0,1 l. «medio litro» cuenta como 0,5 l.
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

// Cualquier indicio de otra cantidad o de una porción dentro de la cláusula.
const otherQuantity =
  /\p{N}|\b(?:medi[oa]s?|half|halves|mitad(?:es)?|cuart[oa]s?|quarters?|terci[oa]s?|thirds?|fracci(?:on|ones)|portions?|porci(?:on|ones)|par(?:es)?|parts?|parte|pedaz[oa]s?|pizcas?|pinches?|poc[oa]s?|poquit[oa]s?|algun[oa]s?|algun|varios|varias|much[oa]s?|algo|some|few|several|couple|gotas?|gotitas?|drops?|cucharad(?:a|as|ita|itas)|cuchar(?:a|on|ones)|spoons?|teaspoons?|tablespoons?|sobres?|sachets?|medidas?|measures?|sorbos?|tragos?|punados?|bocados?|unidades?|units?|mg|mcg|ml|cc|gramos?|grams?|mililitros?|veces|doble|double|triple|twice|once|otra|otro|otras|otros|another|extra|segundo|segunda|primer[oa]?)\b/u;

// «con polvo», «y sal», «más azúcar», «with powder», «and salt», «plus sugar».
const addition =
  /(?:\b(?:con|y|e|mas|junto|alongside|with|and|plus)\b\s+(?:(?:el|la|los|las|lo|the)\s+)?|[&+,/:]+\s*)([\p{L}\p{N}]+)/gu;

const timeWords =
  "durante|por|en|a|al|de|del|la|el|las|los|todo|toda|dia|dias|noche|manana|tarde|siempre|regularmente|aprox|aproximadamente|marcha|ascenso|descenso|subida|bajada|caminata|recorrido|jornada|salida|during|the|day|morning|night|evening|throughout|at|of|on|for|while|hiking|walking|ascent|descent";
const allowedBetweenDrinkAndRepeat = new RegExp(
  "^(?:[\\s,:]*(?:(?:" + timeWords + ")(?![\\p{L}\\p{N}])))*[\\s,:]*$",
  "u",
);

// Verbos de hidratación: «caminá y tomá 500 ml de agua» no agrega otra sustancia.
const hydrationVerb =
  /^(?:tom(?:ar|a|e|en)|beb(?:er|e|an)|hidrat(?:ate|arse|ense)|drink|drinking|hydrate)$/u;
const timeWord = new RegExp("^(?:" + timeWords + ")$", "u");

const drinkHead = new RegExp(
  "^(\\d+(?:[.,]\\d+)?|medio|media|half)\\s*(" + volumeUnit + ")\\b\\s*(?:(?:de|of)\\s+)?" +
    drinkObject.source,
);
const anyRepeat = new RegExp("\\b" + repeatTail + "\\b", "g");

// La excepción de bebida vale solo si el volumen de la bebida es la única
// cantidad de toda la cláusula y no se le agrega ninguna otra sustancia.
function isPlainDrinkClause(clause, m) {
  const matched = m[0];
  const head = matched.match(drinkHead);
  if (!head) return false;
  const tail = matched.slice(head[0].length);
  const rep = new RegExp("\\b" + repeatTail + "\\b").exec(tail);
  if (!rep) return false;
  const between = tail.slice(0, rep.index);
  if (!allowedBetweenDrinkAndRepeat.test(between)) return false;

  const before = clause.slice(0, m.index);
  // Quitar el volumen de la bebida antes de buscar otras cantidades.
  const afterVolume = clause.slice(m.index + head[0].search(drinkObject));
  const rest = (before + " " + afterVolume).replace(anyRepeat, " ");
  if (otherQuantity.test(rest)) return false;

  for (const add of rest.matchAll(addition)) {
    const word = add[1];
    const separator = add[0].slice(0, add[0].length - word.length).trim();
    // Una coma puede separar una indicación de tiempo: «… cada 2 horas, durante la marcha».
    if (/^[,:]$/.test(separator)) {
      // Tras una coma solo se aceptan palabras de tiempo o la propia bebida.
      if (timeWord.test(word) || drinkObject.test(word)) continue;
      return false;
    }
    if (hydrationVerb.test(word) && /^(?:y|and)$/.test(separator)) continue;
    return false;
  }
  return true;
}

function clauseAllowsRepeat(unit, between, amount, clause, m) {
  const u = unit ?? "";
  const context = between ?? "";
  if (new RegExp("^" + volumeUnit + "$", "i").test(u)) {
    return (
      isLargeVolume(amount + " " + u) &&
      immediateDrink.test(context) &&
      isPlainDrinkClause(clause, m)
    );
  }
  if (u) return false;
  // Duraciones o medidas repetidas («20 minute break every 2 hours») no son tomas.
  if (/^\s*(?:minutos?|minutes?|mins?|horas?|hours?|dias?|days?|km|metros?|m)\b/.test(context)) return true;
  return false;
}

const repeatedAt = new RegExp(repeatedIntake.source, "y");
const quantityStart = /\d+(?:[.,]\d+)?|\b(?:medio|media|half)\b/g;

// Lista blanca por oración completa. Hay pauta repetida cuando la misma
// oración tiene una repetición y una cantidad, en cualquier orden. Esa pauta
// bloquea salvo que la oración entera calce con una plantilla cerrada de
// hidratación, sin ninguna otra palabra.
const repeatPhrase =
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
const repeatAnywhere = new RegExp("\\b" + repeatPhrase + "\\b", "g");

const quantityAnywhere =
  /\p{N}|\b(?:medi[oa]s?|half|halves|mitad(?:es)?|cuart[oa]s?|quarters?|terci[oa]s?|thirds?|gotas?|drops?|sobres?|sachets?|cucharad(?:a|as|ita|itas)|cucharas?|spoons?|teaspoons?|tablespoons?|medidas?|unidades?|units?|comprimidos?|capsulas?|tabletas?|sorbos?|tragos?|puffs?|ampollas?|parches?)\b/u;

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

const hydrationSentence = new RegExp(
  "^(?:" +
    hydrationCore + "\\s+" + repeatPhrase +
    "|" +
    repeatPhrase + "\\s*,?\\s*" + hydrationCore +
  ")$",
);

function volumeOfTemplate(sentence) {
  const m = sentence.match(new RegExp(hydrationVolume));
  if (!m) return false;
  const text = m[0];
  if (/^(?:medio|media)\s+litro$/.test(text) || /^half\s+/.test(text)) return true;
  return isLargeVolume(text);
}

function sentenceIsHydration(sentence) {
  const clean = sentence
    .replace(/^[\s,;:]+|[\s,;:]+$/g, "")
    .replace(/\s+/g, " ");
  if (!hydrationSentence.test(clean)) return false;
  return volumeOfTemplate(clean);
}

function sentenceHasRepeatedSchedule(sentence) {
  const repeats = [...sentence.matchAll(repeatAnywhere)];
  if (!repeats.length) return false;
  let rest = sentence;
  for (const r of repeats) rest = rest.replace(r[0], " ");
  return quantityAnywhere.test(rest);
}

function hasRepeatedIntake(text) {
  // La oración es la unidad. El punto y coma no la separa: lo que sigue
  // queda dentro de la misma oración y, si sobra, no calza con la plantilla.
  const sentences = text.split(/[.!?\n]+/);
  for (const sentence of sentences) {
    if (!sentence.trim()) continue;
    if (!sentenceHasRepeatedSchedule(sentence)) continue;
    if (!sentenceIsHydration(sentence)) return true;
  }
  return false;
}

// Familia «gotas y unidades»: gotas, unidades o aplicaciones inyectadas.
const dropsOrUnits =
  /\b\d+\s*(?:gotas?|drops?|unidades|units)\b|\b(?:aplic|inyect|apply|inject)\w*\s+(?:\w+\s+){0,2}(?:gotas?|drops?|unidades|units)\b/;

function applyVerbsAreIntake(text) {
  for (const verb of text.matchAll(applyVerb)) {
    if (applyObject.test(text.slice(verb.index + verb[0].length))) return true;
  }
  return false;
}

// Fármacos frecuentes y marcas comunes en Argentina, para reconocerlos aunque
// estén mal escritos.
const [drugs] = [
  /\b(?:acetazolamida|diamox|dexametasona|dexamethasone|diclofenac|diclofenaco|naproxeno|naproxen|ketorolaco|ketorolac|dipirona|metamizol|cefalexina|cephalexin|ibuprofeno|ibuprofen|paracetamol|acetaminofen|acetaminophen|aspirina|nifedipina|nifedipino|sildenafilo|sildenafil|tadalafilo|tadalafil|prednisona|prednisone|ondansetron|metoclopramida|loperamida|dimenhidrinato|clorfeniramina|loratadina|cetirizina|salbutamol|budesonida|omeprazol|ranitidina|tramadol|ketoprofeno|meloxicam|clonixinato|ergotamina|sumatriptan|azitromicina|ciprofloxacina|eritromicina|doxiciclina|amoxicilina|amoxicillin|penicillin|penicilina|insulina|insulin|tafirol|actron|ibupirac|bayaspirina|buscapina|sertal|clonazepam|alprazolam|tylenol|advil|ibuevanol|migral|dorixina|amoxidal|ventolin|rifaximina|ketorolac)\b/,
];

function editDistance(a, b) {
  let prev = Array.from({ length: b.length + 1 }, (_, j) => j);
  for (let i = 1; i <= a.length; i++) {
    const row = [i];
    for (let j = 1; j <= b.length; j++) {
      row[j] = Math.min(prev[j] + 1, row[j - 1] + 1, prev[j - 1] + (a[i - 1] === b[j - 1] ? 0 : 1));
    }
    prev = row;
  }
  return prev[b.length];
}

// Las marcas cortas solo se reconocen escritas tal cual: con distancia 2,
// «action» o «serial» se confundirían con ellas.
const brandNames = new Set(["tafirol", "actron", "ibupirac", "bayaspirina", "buscapina", "sertal", "clonazepam", "alprazolam", "tylenol", "advil", "ibuevanol", "migral", "dorixina", "amoxidal", "ventolin", "rifaximina"]);
const drugNames = drugs.source.slice(5, -3).split("|").filter((name) => !brandNames.has(name));

function namesDrug(text) {
  if (drugs.test(text)) return true;
  for (const token of text.match(/[a-z]{6,}/g) ?? []) {
    for (const drug of drugNames) {
      if (Math.abs(token.length - drug.length) <= 2 && editDistance(token, drug) <= 2) return true;
    }
  }
  return false;
}

function hasContextualIntake(value) {
  const text = normalizeIntake(value).replace(
    /\bgotas?\s+de\s+(?:lluvia|agua|rocio|condensacion)\b/g,
    " ",
  );
  if (namesDrug(text)) return true;
  if (unitStrength.test(text)) return true;
  if (dropsOrUnits.test(text)) return true;
  if (applyVerbsAreIntake(text)) return true;
  if (hasRepeatedIntake(text)) return true;
  const verbs = [...text.matchAll(intakeVerb)];
  if (!verbs.length) return false;
  if (intakeVerbsAreOrdinary(text)) return false;
  return quantity.test(text) || repeat.test(text);
}

export function hasHealthContent(value) {
  // Excluir solo el topónimo. Revisar el resto de la frase sin alterar el original.
  const normalized = value
    .normalize("NFKD")
    .toLowerCase()
    .replace(/[\p{M}\p{Cf}]/gu, "")
    .replace(/[\s\p{Pd}_]+/gu, " ")
    .replace(/\bvilla dolores\b/g, " ")
    .replace(/\b(?:alimentos?|comida|frutas?|frutos) deshidratad[oa]s?\b/g, " ")
    .replace(/\bdehydrated (?:food|foods|meals?|fruit)\b/g, " ")
    .replace(/\btorn (?:straps?|seams?|fabric|clothing|clothes|gear|laces|soles?)\b/g, " ")
    .replace(/\b(?:correas?|costuras?|cordones|tela) (?:rot[oa]s?|desgarrad[oa]s?)\b/g, " ")
    .replace(/\bfractur(?:as?|ad[oa]s?) (?:de |en |del |sobre )?(?:la |las |el |los )?(?:roca|rocas|pared|paredes|piedra|piedras|bloque|bloques)\b/g, " ")
    .replace(/\b(?:roca|rocas|pared|paredes|piedra|piedras|bloque|bloques) (?:muy |muy )?fracturad[oa]s?\b/g, " ")
    .replace(/\bfractured (?:rock|rocks|wall|walls|stone|boulder|boulders)\b/g, " ")
    .replace(/\b(?:rock|rocks|wall|stone) fractures?\b/g, " ");
  return healthTerms.some((pattern) => pattern.test(normalized)) || hasContextualIntake(value);
}
export { wordsToNumbers };
