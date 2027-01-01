import { TrailError } from "./error.js";

const RAD = Math.PI / 180;
const EARTH_KM = 6371.0088;
const NOISE_M = 3;
const TOLERANCE_M = 1e-9;

function distance(a, b) {
  if (a.lat === b.lat && Math.abs(a.lat) === 90) return 0;
  const deltaLon = Math.abs(b.lon - a.lon);
  const lon = Math.min(deltaLon, 360 - deltaLon);
  const h = Math.sin((b.lat - a.lat) * RAD / 2) ** 2 +
    Math.cos(a.lat * RAD) * Math.cos(b.lat * RAD) *
    Math.sin(lon * RAD / 2) ** 2;
  return 2 * EARTH_KM * Math.asin(Math.sqrt(Math.min(1, h)));
}

export function buildProfile(track) {
  let distanceKm = 0, ascentM = 0, descentM = 0;
  let minElevationM = Infinity, maxElevationM = -Infinity;
  let measured = 0, largeGap = false;
  const points = [], segments = [], warnings = [];
  const bounds = { minLat: 90, minLon: 180, maxLat: -90, maxLon: -180 };

  for (const section of track.segments) {
    // Start fresh at every recording break. Never interpolate across sections.
    let previous, anchor, direction = 0;
    let low = Infinity, high = -Infinity;
    for (const point of section) {
      const { lat, lon, ele } = point;
      bounds.minLat = Math.min(bounds.minLat, lat);
      bounds.maxLat = Math.max(bounds.maxLat, lat);
      bounds.minLon = Math.min(bounds.minLon, lon);
      bounds.maxLon = Math.max(bounds.maxLon, lon);

      if (previous) {
        const km = distance(previous, point);
        const fromKm = distanceKm;
        distanceKm += km;
        if (km > 1) largeGap = true;
        const rise = ele == null || previous.ele == null ? 0 : ele - previous.ele;
        const gradePct = km > 0 ? (rise / (km * 1000)) * 100 : 0;
        segments.push({ fromKm, toKm: distanceKm, gradePct });
      }

      if (ele == null) {
        low = Infinity;
        high = -Infinity;
        direction = 0;
      } else {
        measured++;
        minElevationM = Math.min(minElevationM, ele);
        maxElevationM = Math.max(maxElevationM, ele);
        // Until the first full excursion, either extreme can be its start.
        // The sample that first spans the threshold must be a new extreme.
        if (direction === 0) {
          low = Math.min(low, ele);
          high = Math.max(high, ele);
          anchor = ele === high ? low : high;
        }
        let delta = ele - anchor;
        // Snap subtraction noise at the threshold before counting repeated reversals.
        if (Math.abs(Math.abs(delta) - NOISE_M) <= TOLERANCE_M) {
          delta = Math.sign(delta) * NOISE_M;
        }
        // Extend a confirmed trend immediately, but require 3 m to reverse it.
        if (Math.abs(delta) >= NOISE_M || delta * direction > 0) {
          if (delta > 0) ascentM += delta;
          else descentM -= delta;
          direction = Math.sign(delta);
          anchor = ele;
        }
      }
      points.push({ lat, lon, ele: ele ?? 0, distKm: distanceKm });
      previous = point;
    }
  }
  if (!points.length) throw new TrailError("NO_POINTS", "The trail has no points.");
  if (!measured) warnings.push("No elevation data. Time estimate uses distance only.");
  else if (measured < points.length) warnings.push("Partial elevation data. Ascent may be underestimated.");
  if (track.segments.length > 1) warnings.push("Multiple sections. Gaps between sections are excluded.");
  if (largeGap) warnings.push("Large gap between consecutive points (over 1 km).");

  const hours = distanceKm / 5 + ascentM / 600;
  return {
    name: track.name,
    distanceKm, ascentM, descentM,
    minElevationM: measured ? minElevationM : 0,
    maxElevationM: measured ? maxElevationM : 0,
    startTime: track.segments[0][0].time ?? null,
    points, segments, bounds,
    estimatedHours: { low: hours, high: hours * 1.5 },
    warnings,
  };
}
