// Misma regla que workers/gemini-proxy/schema.js. BYOK debe poder
// comprobar el texto localmente, sin enviar la respuesta al Worker.
const healthTerms = [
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
  /\b(?:frecuencia cardiaca|heart rate|primeros auxilios|first aid|botiquin\w*)\b/,
];

export function hasHealthContent(value) {
  // Excluir solo el topónimo. Revisar el resto de la frase sin alterar el original.
  const normalized = value
    .normalize("NFKD")
    .toLowerCase()
    .replace(/[\p{M}\p{Cf}]/gu, "")
    .replace(/\s+/g, " ")
    .replace(/\bvilla dolores\b/g, " ");
  return healthTerms.some((pattern) => pattern.test(normalized));
}
