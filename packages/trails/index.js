import { TrailError } from "./error.js";
import { readXml } from "./xml.js";

export { TrailError };
export { buildProfile } from "./profile.js";

const children = new Map([
  ["gpx", ["name", "metadata", "trk", "rte"]],
  ["metadata", ["name"]],
  ["trk", ["name", "trkseg"]],
  ["trkseg", ["trkpt"]],
  ["rte", ["name", "rtept"]],
  ["trkpt", ["ele", "time"]],
  ["rtept", ["ele", "time"]],
]);

function decimal(value) {
  const text = value?.trim();
  return /^[+-]?(?:\d+(?:\.\d*)?|\.\d+)$/.test(text) ? Number(text) : NaN;
}

function coordinate(value, key, limit) {
  const number = decimal(value);
  // At the boundary, Number can round an out-of-range fraction back to the limit.
  let outside = !Number.isFinite(number) || Math.abs(number) > limit;
  if (Math.abs(number) === limit) {
    const [whole, fraction = ""] = value.split(".");
    outside = Math.abs(Number(whole)) === limit && /[1-9]/.test(fraction);
  }
  if (outside) {
    throw new TrailError("INVALID_COORDINATE", `Expected ${key} between -${limit} and ${limit}.`);
  }
  return number;
}

function timestamp(text) {
  const match = /^(\d{4}-\d\d-\d\d)T(\d\d:[0-5]\d:[0-5]\d(?:\.\d+)?)(Z|[+-]\d\d:[0-5]\d)?$/.exec(text);
  if (!match) return null;
  const [, calendar, clock, zone = "Z"] = match;
  if (zone !== "Z" && zone.slice(1) > "14:00") return null;
  if (clock.slice(0, 2) >= "24" && !/^24:00:00(?:\.0+)?$/.test(clock)) return null;
  const day = new Date(calendar);
  if (!Number.isFinite(+day) || !day.toISOString().startsWith(calendar)) return null;
  const date = new Date(calendar + "T" + clock + zone);
  return Number.isFinite(+date) ? date.toISOString() : null;
}

export function parseGpx(text) {
  const stack = [];
  const segments = [];
  let namespace, name, metadataName, segment, point;
  let count = 0;

  for (const event of readXml(text)) {
    const parent = stack.at(-1);
    if (typeof event === "string") {
      if (parent.parts) parent.parts.push(event);
      continue;
    }
    if (event === null) {
      const field = stack.pop();
      if (!field.parts) continue;
      const value = field.parts.join("").trim();
      if (field.tag === "name" && value) {
        if (["trk", "rte"].includes(stack.at(-1).tag)) name ??= value;
        else metadataName ??= value;
      } else if (field.tag === "ele") {
        const ele = decimal(value);
        // Ignore values too large to retain metre precision in JS arithmetic.
        point.ele = Math.abs(ele) <= Number.MAX_SAFE_INTEGER ? ele : null;
      } else if (field.tag === "time") {
        point.time = timestamp(value);
      }
      continue;
    }

    let tag = event.name;
    if (!parent) {
      if (tag !== "gpx") throw new TrailError("INVALID_GPX", "Expected a GPX root element.");
      namespace = event.ns;
    } else if (namespace !== event.ns || !children.get(parent.tag)?.includes(tag)) {
      tag = null; // Ignore foreign namespaces and entire extension subtrees.
    }
    stack.push({ tag, parts: ["name", "ele", "time"].includes(tag) ? [] : null });
    if (tag === "trkseg" || tag === "rte") segment = [];
    if (tag === "trkpt" || tag === "rtept") {
      if (++count > 100_000) throw new TrailError("TOO_LARGE", "GPX exceeds 100,000 points.");
      point = {
        lat: coordinate(event.attrs.lat, "lat", 90),
        lon: coordinate(event.attrs.lon, "lon", 180),
        ele: null,
        time: null,
      };
      if (!segment.length) segments.push(segment);
      segment.push(point);
    }
  }
  if (!count) throw new TrailError("NO_POINTS", "GPX contains no track or route points.");
  return { name: name ?? metadataName ?? "Unnamed trail", segments };
}
