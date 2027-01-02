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

// Medicación, ronda 3. Se normaliza el texto completo antes de evaluarlo:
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
  "\\b(?:(?:" + Object.keys(hundreds).join("|") + "|one hundred|two hundred|three hundred|four hundred|five hundred|six hundred|seven hundred|eight hundred|nine hundred|hundred)(?:\s+(?:y\s+|and\s+)?(?:uno|una|un|dos|tres|cuatro|cinco|seis|siete|ocho|nueve|diez|once|doce|trece|catorce|quince|veinte|treinta|cuarenta|cincuenta|one|two|three|four|five|six|seven|eight|nine|ten|twenty|thirty|forty|fifty))?|mil|thousand|(?:" +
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
  /\b(?:tom(?:ar|a|e|en|an|es|amos|alo|ala|arlo|arla|enlo|enla|elo|ela|ate|ense)|inger(?:ir|i|is|e|a|an|ilo|ila)|ingier\w*|administr(?:ar|a|e|en|an|arlo|arla|alo|ala)|take|taking|takes|ingest|administer)\b/g;
// Objetos cotidianos: agua, bebidas, comida, y acciones de montaña como
// tomar una foto o un sendero. Si el verbo de toma tiene uno de estos
// objetos, no cuenta como toma.
const ordinaryObject =
  /^\s+(?:(?:unos?|unas?|al|menos|aproximadamente|solo|cerca|entre|\d+[.,]?\d*|medio|media|l|litros?|ml|cc|mililitros?|milliliters?|millilitres?|g|gr|gramos?|sorbos?|tragos?|bocados?|puñados?|punados?|de|del|el|la|los|las|un|una|a|an|the|of|some)\s+){0,8}(?:agua|liquidos?|bebidas?|frutos?|frutas?|comida|alimentos?|caldo|te|mate|jugos?|nueces|chocolate|galletas?|barritas?|sendero|camino|ruta|desvio|bifurcacion|foto\w*|precaucion\w*|descanso\w*|decision\w*|nota\w*|bateria\w*|energia|abrigo|linterna|mapa|baston\w*|water|fluids?|drinks?|food|snacks?|trail|path|route|photo\w*|break|pictures?)\b/;
const ordinaryFood =
  /^\s*(?:de\s+)?(?:agua|liquidos?|bebidas?|frutos?|frutas?|comida|alimentos?|caldo|te|mate|jugos?|nueces|chocolate|water|fluids?|drinks?|food|snacks?)\b/;
const amountUnit = /\d+(?:[.,]\d+)?\s*(?:ml|cc|g|gr|gramos?|mililitros?)\b/g;

function intakeVerbsAreOrdinary(text) {
  let found = false;
  for (const verb of text.matchAll(intakeVerb)) {
    found = true;
    const rest = text.slice(verb.index + verb[0].length);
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

const bareRepeated =
  /(?:\d|\b(?:medio|media)\b)\s*(?:ml|cc|g|gr|gramos?|mililitros?)\s+(?:cada|every)\s+(?:\d{1,2}|dia)\s*(?:h|hs|hrs|horas?|hours?)?\b(?!\s+(?:de\s+)?(?:agua|liquidos?|frutos?|frutas?|comida|bebida\w*|nueces|water|food)\b)/;

// Fármacos frecuentes, para reconocerlos aunque estén mal escritos.
const [drugs] = [
  /\b(?:acetazolamida|diamox|dexametasona|dexamethasone|diclofenac|diclofenaco|naproxeno|naproxen|ketorolaco|ketorolac|dipirona|metamizol|cefalexina|cephalexin|ibuprofeno|ibuprofen|paracetamol|acetaminofen|acetaminophen|aspirina|nifedipina|nifedipino|sildenafilo|sildenafil|tadalafilo|tadalafil|prednisona|prednisone|ondansetron|metoclopramida|loperamida|dimenhidrinato|clorfeniramina|loratadina|cetirizina|salbutamol|budesonida|omeprazol|ranitidina|tramadol|ketoprofeno|meloxicam|clonixinato|ergotamina|sumatriptan|azitromicina|ciprofloxacina|eritromicina|doxiciclina|amoxicilina|amoxicillin|penicillin|penicilina|insulina|insulin)\b/,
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

const drugNames = drugs.source.slice(5, -3).split("|");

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
  if (bareRepeated.test(text)) return true;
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
    .replace(/\b(?:correas?|costuras?|cordones|tela) (?:rot[oa]s?|desgarrad[oa]s?)\b/g, " ");
  return healthTerms.some((pattern) => pattern.test(normalized)) || hasContextualIntake(value);
}
