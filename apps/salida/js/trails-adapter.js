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
  return trails.buildProfile(trails.parseGpx(text), {});
}

// Fallback temporal de vista previa. Sin cálculo de distancia, desnivel o tiempos.
function preview(text) {
  const xml = new DOMParser().parseFromString(text, "application/xml");
  if (xml.documentElement.localName !== "gpx" || xml.querySelector("parsererror")) {
    throw new Error("GPX inválido.");
  }
  const number = (value) => (value?.trim() ? Number(value) : NaN);
  const points = Array.from(xml.querySelectorAll("trkpt, rtept"), (item) => ({
    lat: number(item.getAttribute("lat")),
    lon: number(item.getAttribute("lon")),
    ele: number(item.querySelector("ele")?.textContent),
  }));
  if (points.length < 2 || !points.every((p) => Math.abs(p.lat) <= 90 && Math.abs(p.lon) <= 180)) {
    throw new Error("Faltan puntos válidos en el GPX.");
  }
  return {
    name: xml.querySelector("trk > name, rte > name")?.textContent || "Mi GPX",
    points,
    preview: true,
  };
}
