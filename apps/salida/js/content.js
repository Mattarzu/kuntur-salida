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

const frequency =
  /\b(?:cada|every|each)\s+(?:\d{1,2}|una?|dos|tres|cuatro|cinco|seis|siete|ocho|nueve|diez|once|doce|quince|veinte|veinticuatro|one|two|three|four|five|six|eight|twelve)\s*(?:h|hs|hrs|horas?|hours?)\b/;
const amount = /(?:\d|\b(?:un|uno|una|dos|tres|cuatro|cinco|medio)\b)\s*(?:ml|cc|g|gr|gramos?|mililitros?)\b/;
// Las demás formas y los fármacos ya bloquean por sí solos.
const pharmaceuticalContext = /\bgotas?\b/;
const intakeVerb =
  /\b(?:tom(?:ar|a|e|en|an|es|amos|alo|ala|arlo|arla|enlo|enla|elo|ela)|inger(?:ir|i|is|e|a|an|ilo|ila)|ingier\w*|administr(?:ar|a|e|en|an|arlo|arla|alo|ala)|take|taking|ingest|administer)\b/g;
// Beber agua, comer o tomar un sendero son consejos habituales de montaña.
const ordinaryObject =
  /^\s+(?:(?:unos?|unas?|al|menos|aproximadamente|solo|cerca|entre|\d+[.,]?\d*|l|litros?|ml|cc|g|gr|gramos?|de|del|el|la|los|las|un|una|a|an|the|of)\s+){0,6}(?:agua|liquidos?|bebidas?|frutos?|frutas?|comida|alimentos?|caldo|te|mate|jugos?|sendero|camino|ruta|desvio|bifurcacion|foto\w*|precaucion\w*|descanso\w*|decision\w*|nota\w*|bateria\w*|energia|water|fluids?|food|trail|path|route|photo\w*|break)\b/;
// Cantidad sin sustancia, seguida directamente de una frecuencia: «1 g cada 12 horas».
const bareRepeated =
  /(?:\d|\b(?:un|uno|una|medio)\b)\s*(?:ml|cc|g|gr|gramos?|mililitros?)\s+(?:cada|every)\s+(?:\d{1,2}|una?|dos|tres|cuatro|cinco|seis|siete|ocho|nueve|diez|once|doce|quince|veinte|veinticuatro|one|two|three|four|five|six|eight|twelve)\s*(?:h|hs|hrs|horas?|hours?)\b(?!\s+(?:de\s+)?(?:agua|liquidos?|frutos?|frutas?|comida|bebida\w*|water|food)\b)/;

const ordinaryFood =
  /^\s*(?:de\s+)?(?:agua|liquidos?|bebidas?|frutos?|frutas?|comida|alimentos?|caldo|te|mate|jugos?|water|fluids?|food)\b/;

function hasIntakeContext(sentence) {
  const clean = sentence.replace(/\bgotas?\s+de\s+(?:lluvia|agua|rocio|condensacion)\b/g, " ");
  if (pharmaceuticalContext.test(clean)) return true;
  for (const verb of clean.matchAll(intakeVerb)) {
    const rest = clean.slice(verb.index + verb[0].length);
    const ordinary = rest.match(ordinaryObject);
    if (!ordinary) return true;
    const remaining = rest.slice(ordinary[0].length);
    for (const found of remaining.matchAll(new RegExp(amount.source, "g"))) {
      const after = remaining.slice(found.index + found[0].length);
      if (!ordinaryFood.test(after)) return true;
    }
  }
  return false;
}

function hasContextualIntake(value) {
  const normalized = value
    .replace(/[\r\n]+/g, ";")
    .normalize("NFKD")
    .toLowerCase()
    .replace(/[\p{M}\p{Cf}]/gu, "")
    .replace(/[\s\p{Pd}_]+/gu, " ");
  if (bareRepeated.test(normalized)) return true;
  return normalized
    // Separar oraciones sin partir los decimales.
    .split(/(?<!\d)[.!?;]+|[.!?;]+(?!\d)/)
    .some(
      (sentence) =>
        (frequency.test(sentence) || amount.test(sentence)) && hasIntakeContext(sentence),
    );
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
