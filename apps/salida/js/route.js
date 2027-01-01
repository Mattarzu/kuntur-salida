// Puntos de referencia. Las muestras sintéticas son solo para la gráfica.
export const presets = [
  ["Champaquí", -31.9833, -64.9333, 2789, 16.4, 1410, "7–9"],
  ["Uritorco", -30.8442, -64.4761, 1979, 10.8, 940, "5–7"],
  ["Los Gigantes", -31.4188, -64.8061, 2374, 12.6, 820, "5–6"],
  ["La Cumbrecita", -31.9005, -64.7729, 1450, 5.6, 220, "2–3"],
].map(([name, lat, lon, ele, distanceKm, ascentM, hours], index) => {
  const slopes = [
    0, 0.07, 0.05, 0.12, 0.28, 0.32, 0.29, 0.41, 0.42, 0.51, 0.69, 0.64, 0.7, 0.92, 1, 0.88, 0.82, 0.84, 0.72,
    0.68, 0.52, 0.48, 0.43, 0.26, 0.22, 0.23, 0.1, 0.08, 0,
  ];
  const samples = Array.from({ length: 225 }, (_, i) => {
    const k = Math.floor(i / 8),
      t = (i % 8) / 8;
    const value =
      slopes[k] +
      t * ((slopes[k + 1] ?? 0) - slopes[k]) +
      Math.sin(i * (1.6 + index)) * 0.013 +
      Math.sin(i * 0.47) * 0.012 +
      index * 0.025 * Math.sin(i * 0.1);
    return {
      ele: Math.round(ele - ascentM * 0.85 * (1 - Math.min(value, 1))),
      distKm: (i / 224) * distanceKm,
    };
  });
  samples[112].ele = ele;
  return { name, lat, lon, ele, distanceKm, ascentM, hours, samples, preset: true };
});

// Índices sobre la serie original para conservar el eje aun con huecos.
export function runs(points, elevations = false) {
  const spans = [];
  points.forEach((p, i) => {
    if (elevations && !Number.isFinite(p.ele)) return;
    if (spans.at(-1)?.[1] === i - 1 && points[i - 1].section === p.section) spans.at(-1)[1] = i;
    else spans.push([i, i]);
  });
  return spans;
}

export function draw(plot, route) {
  const points = route.samples || route.points;
  if (points?.length === 1) {
    plot.textContent = "Hacen falta al menos dos puntos para el perfil. Consultá el inicio en el mapa.";
    return;
  }
  const measured = points?.filter((p) => Number.isFinite(p.ele));
  if (!measured?.length) {
    plot.textContent = "Sin elevaciones. Consultá el mapa o cargá un GPX con alturas.";
    return;
  }
  const w = plot.clientWidth,
    unit = parseFloat(getComputedStyle(plot).fontSize);
  const left = unit * 3.4,
    top = unit * 2.3,
    right = w - 1.5 * unit;
  const bottom = (document.documentElement.classList.contains("large") ? 15 : 11.75) * unit;
  const peak = measured.reduce((a, b) => (a.ele > b.ele ? a : b));
  const low = measured.reduce((a, b) => Math.min(a, b.ele), peak.ele);
  const span = Math.max(1, peak.ele - low);
  const x = (p, i) =>
    left + (right - left) * (route.distanceKm ? p.distKm / route.distanceKm : i / (points.length - 1));
  const y = (p) => top + ((peak.ele - p.ele) / span) * (bottom - top) * 0.93;
  const peakX = x(peak, points.indexOf(peak));
  const stride = Math.ceil(points.length / 2000);
  const lines = [],
    areas = [];
  for (const [first, last] of runs(points, true)) {
    let line = "";
    for (let i = first; i <= last; i++) {
      const p = points[i];
      if (i !== first && i !== last && i % stride && p !== peak) continue;
      line += (i === first ? "M" : "L") + x(p, i).toFixed(1) + " " + y(p).toFixed(1);
    }
    // Una muestra aislada se dibuja como punto, sin interpolar la altura.
    lines.push(first === last ? line + "h0" : line);
    if (first !== last) {
      areas.push(line + "L" + x(points[last], last) + " " + bottom + "H" + x(points[first], first) + "Z");
    }
  }
  const svg = document.createElementNS("http://www.w3.org/2000/svg", "svg");
  svg.setAttribute("role", "img");
  svg.setAttribute(
    "aria-label",
    "Perfil de elevación de " +
      low +
      " a " +
      peak.ele +
      " metros. Eje horizontal en " +
      (route.distanceKm ? (route.distanceKm < 1 ? "metros" : "kilómetros") : "puntos") +
      (lines.length > 1 ? ". " + lines.length + " tramos separados." : "."),
  );
  function shape(tag, attrs, text) {
    const el = document.createElementNS(svg.namespaceURI, tag);
    for (const [k, v] of Object.entries(attrs)) el.setAttribute(k, v);
    if (text !== undefined) el.textContent = text;
    svg.append(el);
  }
  shape("path", {
    d: areas.join(""),
    fill: "var(--yellow)",
    "fill-opacity": ".55",
    stroke: lines.length > 1 ? "var(--paper)" : "none",
    "stroke-width": 5,
  });
  const steps = w < 430 ? 2 : 4;
  for (let i = 0; i <= steps; i++) {
    const cx = left + ((right - left) * i) / steps,
      cy = top + ((bottom - top) * i) / steps;
    shape("path", {
      d: "M" + left + " " + cy + "H" + right + "M" + cx + " " + top + "V" + bottom,
      class: "grid",
    });
    shape(
      "text",
      { x: left - 9, y: cy + 4, "text-anchor": "end" },
      Math.round(peak.ele - (span * i) / steps / 0.93) + " m",
    );
    const label = route.distanceKm
      ? route.distanceKm < 1
        ? Math.round((route.distanceKm * 1000 * i) / steps) + " m"
        : ((route.distanceKm * i) / steps).toFixed(1).replace(".", ",") + " km"
      : "#" + Math.round(1 + ((points.length - 1) * i) / steps);
    shape("text", { x: cx, y: bottom + unit * 1.35, "text-anchor": "middle" }, label);
  }
  shape("path", {
    d: lines.join(""),
    fill: "none",
    "stroke-linecap": "round",
    stroke: "currentColor",
    "stroke-width": 2.4,
  });
  if (lines.length === 1)
    shape("path", {
      d: "M" + peakX + " " + top + "V" + bottom,
      stroke: "currentColor",
      "stroke-dasharray": "4 4",
    });
  shape("circle", {
    cx: peakX,
    cy: top,
    r: 5,
    fill: "var(--yellow)",
    stroke: "currentColor",
    "stroke-width": 3,
  });
  shape(
    "text",
    {
      x: Math.max(left, Math.min(peakX, right - 10)),
      y: top - 14,
      "font-weight": 700,
      "text-anchor": "middle",
    },
    Math.round(peak.ele) + " m",
  );
  plot.replaceChildren(svg);
}

let leaflet, map;
async function loadLeaflet() {
  const css = document.createElement("link"),
    js = document.createElement("script");
  css.rel = "stylesheet";
  css.href = "https://unpkg.com/leaflet@1.9.4/dist/leaflet.css";
  css.integrity = "sha256-p4NxAoJBhIIN+hmNHrzRCf9tD/miZyoHS5obTRR9BMY=";
  js.src = "https://unpkg.com/leaflet@1.9.4/dist/leaflet.js";
  js.integrity = "sha256-20nQCchB9co0qIjJZRGuk2/Z9VM+kNiyxNV1lvTlZBo=";
  await Promise.all(
    [css, js].map(
      (el) =>
        new Promise((resolve, reject) => {
          el.crossOrigin = "anonymous";
          el.onload = resolve;
          el.onerror = reject;
          document.head.append(el);
        }),
    ),
  );
  return window.L;
}

export async function drawMap(container, status, route) {
  status.textContent = "Cargando mapa…";
  try {
    const L = await (leaflet ??= loadLeaflet());
    if (container.closest("[hidden]")) return;
    map?.remove();
    map = L.map(container, { zoomAnimation: false, fadeAnimation: false, scrollWheelZoom: false });
    map.attributionControl.setPrefix('<a href="https://leafletjs.com">Leaflet</a>');
    status.textContent = "";
    L.tileLayer("https://{s}.tile.opentopomap.org/{z}/{x}/{y}.png", {
      maxZoom: 17,
      attribution:
        '© <a href="https://www.openstreetmap.org/copyright">OpenStreetMap</a>, SRTM · © <a href="https://opentopomap.org">OpenTopoMap</a> (<a href="https://creativecommons.org/licenses/by-sa/3.0/">CC BY-SA</a>)',
    })
      .on("tileerror", () => {
        status.textContent = "Faltan partes del mapa de OpenTopoMap. Revisá la conexión.";
      })
      .addTo(map);
    if (route.points) {
      const sections = runs(route.points).map(([first, last]) =>
        route.points.slice(first, last + 1).map((p) => [p.lat, p.lon]),
      );
      const track = L.polyline(sections, { color: "#a32800" }).addTo(map);
      for (const section of sections) {
        if (section.length === 1) L.circleMarker(section[0], { color: "#a32800", radius: 4 }).addTo(map);
      }
      map.fitBounds(track.getBounds(), { padding: [18, 18], maxZoom: 16 });
    } else map.setView([route.lat, route.lon], 12);
    L.circleMarker([route.lat, route.lon], { color: "black", fillColor: "#ffcc15", fillOpacity: 1 }).addTo(
      map,
    );
  } catch {
    leaflet = null;
    status.textContent = "No se pudo cargar Leaflet. El perfil sigue disponible.";
  }
}
