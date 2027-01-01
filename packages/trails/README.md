# @kuntur/trails

A dependency-free ES module for GPX text and hiking profiles. It runs locally in
modern browsers and Node.js 20+. It uses neither the DOM nor the network.

## Usage

With the package linked, import from `@kuntur/trails`. For an unbundled browser
app, import the relative URL of `packages/trails/index.js` and serve its sibling
modules alongside it.

```js
import { parseGpx, buildProfile, TrailError } from "@kuntur/trails";

export async function readTrail(file) {
  try {
    const track = parseGpx(await file.text());
    return buildProfile(track);
  } catch (error) {
    if (error instanceof TrailError) console.warn(error.code, error.message);
    throw error;
  }
}
```

From the repository root, try a synthetic recording offline and run the tests.

```sh
node --input-type=module <<'JS'
import { readFileSync } from "node:fs";
import { parseGpx, buildProfile } from "./packages/trails/index.js";
const track = parseGpx(readFileSync("fixtures/gpx/sierra.gpx", "utf8"));
console.log(buildProfile(track));
JS
node --test packages/trails/*.test.js
```

The example covers about 2.244 km with 130 m up and 120 m down. All four GPX
fixtures are synthetic.

## Parsing

`parseGpx(text)` returns `{ name, segments }`. Each nonempty track segment or
route becomes an array of `{ lat, lon, ele, time }` points in document order.
The first track or route name takes precedence over the document name, with
`Unnamed trail` as a fallback. Treat names as untrusted text when displaying them.

The reader accepts unprefixed, default-namespaced and prefixed GPX. It skips
waypoints, extensions and elements outside the root namespace. It reads an XML
1.0 subset, checks nesting and attributes, and does no schema validation. Only
the five predefined XML entities and numeric character references are decoded.
DTD declarations and external entities are rejected.

Missing or unusable optional fields become `null`. Elevation is in metres.
Point times use ISO 8601, normalized to UTC. A missing timezone means UTC.

| TrailError code | Meaning |
| --- | --- |
| `INVALID_XML` | Malformed XML or unsupported XML syntax |
| `INVALID_GPX` | Root element is not `gpx` |
| `NO_POINTS` | No track or route points |
| `INVALID_COORDINATE` | Missing or invalid decimal latitude (±90°) or longitude (±180°) |
| `TOO_LARGE` | Over 5 MiB of UTF-8 text, 100,000 points, 64 nested elements or 128 attributes per element |

## Profile

`buildProfile(track)` returns the [section A profile](../../docs/CONTRACTS.md#a-trail-profile-packagestrails)
without changing the parsed track.

- Distance uses the haversine formula with a 6371.0088 km radius. Bounds are
  numeric latitude and longitude extrema. The first point supplies `startTime`.
- Each adjacent pair within one recording produces a grade in percent, based
  on raw elevation change divided by horizontal distance. Across a recording
  break, cumulative distance stays level and no grade or climb is added.
- Ascent and descent use a 3 m threshold. Small steps accumulate until they
  establish a trend. The trend follows new extremes and reverses only after
  a 3 m change. Missing elevations reset the trend.
- Numeric profile fields use zero for missing elevations, unavailable grades
  and zero-distance grades. Only measured elevations contribute to extrema.
  Use the parsed points to distinguish missing data from sea level.
- Warnings flag missing or partial elevation, multiple recordings and gaps
  over 1 km within a recording. Such gaps count as straight-line distances.
- The low estimate is `distanceKm / 5 + ascentM / 600` hours. The high estimate
  adds a 50% margin. This planning range cannot account for actual conditions.
