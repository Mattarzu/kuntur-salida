// En la raíz del monorepo se resuelve desde apps/salida/. Pages también
// puede servir la carpeta de A en /packages/trails/ o usar trailsUrl.
export async function loadProfile(text) {
  const path = window.KUNTUR_CONFIG.trailsUrl || "../../packages/trails/index.js";
  let trails;
  try {
    trails = await import(new URL(path, document.baseURI).href);
  } catch (error) {
    if (!(error instanceof TypeError)) throw error;
    return preview(text);
  }
  return trailProfile(trails, text);
}

export function trailProfile(trails, text) {
  const track = trails.parseGpx(text);
  const profile = trails.buildProfile(track, {});
  // El perfil conserva las distancias acumuladas, pero aplana los tramos y
  // sustituye alturas ausentes por cero. La grabación original distingue ambos.
  let index = 0,
    measured = 0;
  for (const [section, samples] of track.segments.entries()) {
    for (const { ele } of samples) {
      const point = profile.points[index++];
      point.section = section;
      point.ele = ele;
      if (Number.isFinite(ele)) measured++;
    }
  }
  if (measured < index) {
    profile.incompleteElevation = true;
    delete profile.ascentM;
    delete profile.descentM;
    delete profile.estimatedHours;
    if (!measured) {
      delete profile.minElevationM;
      delete profile.maxElevationM;
    }
  }
  const warnings = [];
  if (profile.incompleteElevation) warnings.push("Faltan alturas. Sin desnivel ni tiempo estimado.");
  if (track.segments.length > 1) warnings.push("Se excluyen los saltos entre grabaciones.");
  if (profile.segments.some((s) => s.toKm - s.fromKm > 1))
    warnings.push("Hay puntos a más de 1 km entre sí.");
  return { ...profile, warnings };
}

export function terrain(route) {
  if (route.preset || route.preview) return {};
  const fields = [
    "distanceKm",
    "ascentM",
    "descentM",
    "minElevationM",
    "maxElevationM",
    "estimatedHours",
    "incompleteElevation",
  ];
  return Object.fromEntries(fields.filter((key) => route[key] != null).map((key) => [key, route[key]]));
}

// Misma sintaxis decimal que packages/trails. Number también aceptaría bases
// alternativas y exponentes. Comprobar la fracción en el límite evita redondearla.
function decimal(value, limit) {
  const text = value?.trim();
  if (!/^[+-]?(?:\d+(?:\.\d*)?|\.\d+)$/.test(text)) throw new Error("Decimal inválido en el GPX.");
  const number = Number(text);
  const [whole, fraction = ""] = text.split(".");
  if (Math.abs(number) > limit || (Math.abs(Number(whole)) === limit && /[1-9]/.test(fraction))) {
    throw new Error("Valor fuera de rango en el GPX.");
  }
  return number;
}

// Vista previa sin cálculo de distancia, desnivel o tiempos.
function preview(text) {
  const xml = new DOMParser().parseFromString(text, "application/xml");
  const root = xml.documentElement;
  if (root.localName !== "gpx" || xml.querySelector("parsererror")) throw new Error("GPX inválido.");
  const children = (node, name) =>
    Array.from(node.children).filter((el) => el.namespaceURI === root.namespaceURI && el.localName === name);
  const points = [];
  let section = 0,
    name;
  for (const track of root.children) {
    if (track.namespaceURI !== root.namespaceURI || !["trk", "rte"].includes(track.localName)) continue;
    name ||= children(track, "name")[0]?.textContent;
    const route = track.localName === "rte";
    for (const group of route ? [track] : children(track, "trkseg")) {
      for (const item of children(group, route ? "rtept" : "trkpt")) {
        const ele = children(item, "ele")[0];
        points.push({
          lat: decimal(item.getAttribute("lat"), 90),
          lon: decimal(item.getAttribute("lon"), 180),
          ele: ele ? decimal(ele.textContent, Number.MAX_SAFE_INTEGER) : null,
          section,
        });
      }
      section++;
    }
  }
  if (!points.length) {
    throw new Error("Faltan puntos válidos en el GPX.");
  }
  return { name: name || "Mi GPX", points, preview: true };
}
