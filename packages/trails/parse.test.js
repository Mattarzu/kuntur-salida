import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import test from "node:test";
import { buildProfile, parseGpx, TrailError } from "@kuntur/trails";

function rejects(xml, code) {
  assert.throws(() => parseGpx(xml), error =>
    error instanceof TrailError && error.code === code && Boolean(error.message));
}

test("reads only GPX fields in their proper namespace and parent", () => {
  const track = parseGpx(`\uFEFF<?xml version='1.0' standalone='yes'?>
    <?sample ignore?>
    <gpx xmlns="urn:gpx" xmlns:g="urn:gpx" xmlns:x="urn:other">
      <metadata><name>Fallback</name></metadata>
      <!-- <trk/> -->
      <g:trk>
        <g:name><![CDATA[Cerro <A>]]> &amp; Pe&#241;a &#x26; &quot;B&quot;</g:name>
        <trkseg>
          <x:trkpt lat="50" lon="50" />
          <extensions><trkpt lat="10" lon="20"/></extensions>
          <trkpt xmlns="urn:other" lat="20" lon="30"/>
          <g:trkpt lon='-180' lat = '90' x:label=">">
            <x:ele>999</x:ele>
            <g:ele>-12.5</g:ele>
            <time>2027-01-01T01:02:03.456-03:00</time>
          </g:trkpt>
        </trkseg>
        <trkseg/>
      </g:trk>
      <rte><rtept lat="-90" lon="180" /></rte>
    </gpx>`);
  assert.deepEqual(track, {
    name: 'Cerro <A> & Peña & "B"',
    segments: [
      [{ lat: 90, lon: -180, ele: -12.5, time: "2027-01-01T04:02:03.456Z" }],
      [{ lat: -90, lon: 180, ele: null, time: null }],
    ],
  });
});

test("normalizes optional fields consistently, preserving genuine zero", () => {
  const track = parseGpx(`<gpx><metadata><name>Sample</name></metadata><rte>
    <rtept lat=".5" lon="+0"><ele>0</ele><time>2027-01-01T00:00:00</time></rtept>
    <rtept lat="1" lon="2"><ele>3m</ele><time>2027-02-29T00:00:00Z</time></rtept>
  </rte></gpx>`);
  assert.equal(track.name, "Sample");
  assert.deepEqual(track.segments[0], [
    { lat: 0.5, lon: 0, ele: 0, time: "2027-01-01T00:00:00.000Z" },
    { lat: 1, lon: 2, ele: null, time: null },
  ]);
});

function startTime(clock) {
  const track = parseGpx(`<gpx><rte><rtept lat="0" lon="0">
    <time>2027-12-31T${clock}</time>
  </rtept></rte></gpx>`);
  return buildProfile(track).startTime;
}

test("startTime accepts offsets only through ±14:00", () => {
  assert.equal(startTime("12:00:00+14:00"), "2027-12-30T22:00:00.000Z");
  assert.equal(startTime("12:00:00-14:00"), "2028-01-01T02:00:00.000Z");
  for (const offset of ["+23:59", "-15:00", "+14:01", "-14:01", "+13:60"]) {
    assert.equal(startTime("12:00:00" + offset), null, offset);
  }
});

test("startTime treats 24:00:00 as midnight on the following day", () => {
  assert.equal(startTime("24:00:00Z"), "2028-01-01T00:00:00.000Z");
  assert.equal(startTime("24:00:00.000+01:00"), "2027-12-31T23:00:00.000Z");
  assert.equal(startTime("24:00:00"), "2028-01-01T00:00:00.000Z");
  for (const clock of ["24:01:00Z", "24:00:01Z", "24:00:00.0001Z", "25:00:00Z"]) {
    assert.equal(startTime(clock), null, clock);
  }
});

test("distinguishes wrong root, empty trails and invalid coordinates", () => {
  rejects("<xml/>", "INVALID_GPX");
  for (const body of ["", "<wpt lat='0' lon='0'/>", "<trk><trkseg/></trk>", "<rte/>"]) {
    rejects(`<gpx>${body}</gpx>`, "NO_POINTS");
  }
  for (const lat of ["", " ", "NaN", "0x10", "1e1", "1m", "-90.01", "91"]) {
    rejects(`<gpx><trk><trkseg><trkpt lat="${lat}" lon="0"/></trkseg></trk></gpx>`, "INVALID_COORDINATE");
  }
  for (const attrs of ["lon='0'", "lat='1'", "lat='0' lon='-181'", "lat='0' lon='180.1'"]) {
    rejects(`<gpx><rte><rtept ${attrs}/></rte></gpx>`, "INVALID_COORDINATE");
  }
});

test("coordinate limits apply before decimal rounding", () => {
  const route = (lat, lon) => `<gpx><rte><rtept lat="${lat}" lon="${lon}"/></rte></gpx>`;
  for (const sign of ["", "-"]) {
    rejects(route(sign + "90.000000000000001", "0"), "INVALID_COORDINATE");
    rejects(route("0", sign + "180.000000000000001"), "INVALID_COORDINATE");
  }
  parseGpx(route("+090.000", "-0180.000"));
  parseGpx(route("89.999999999999999", "-179.999999999999999"));
});

test("XML declarations allow only XML 1.0 whitespace", () => {
  const gpx = "<gpx><rte><rtept lat='0' lon='0'/></rte></gpx>";
  parseGpx("<?xml\tversion\r=\n'1.0' ?>" + gpx);
  rejects("<?xml\u00a0version='1.0'?>" + gpx, "INVALID_XML");
  rejects("<?xml version='1.0' encoding=\u00a0'UTF-8'?>" + gpx, "INVALID_XML");
  rejects("<?xml version='1.0' standalone='yes'\u2003?>" + gpx, "INVALID_XML");
});

test("invalid XML 1.0 name characters raise INVALID_XML even in extensions", () => {
  for (const markup of [
    "<x a²='1'/>", "<x²/>", "<x xmlns:p²='urn:test'/>", "<?a²?>",
    "<x\u037e/>", "<\u0300x/>", "<x\u{f0000}/>",
  ]) {
    rejects("<gpx><rte><rtept lat='0' lon='0'/></rte><extensions>" +
      markup + "</extensions></gpx>", "INVALID_XML");
  }
});

test("XML 1.0 names allow Unicode starts and additional continuation characters", () => {
  parseGpx("<gpx xmlns:\u200c='urn:test'><rte><rtept lat='0' lon='0'/></rte>" +
    "<\u200c:\u{10000} a0·\u0300\u203f='²'/></gpx>");
});

test("malformed documents fail even after a valid point", () => {
  const invalid = readFileSync(new URL("../../fixtures/gpx/invalid.gpx", import.meta.url), "utf8");
  const start = "<gpx><rte><rtept lat='0' lon='0'/></rte>";
  for (const xml of [
    invalid, null, "", "<gpx>", "extra<gpx/>", "<gpx/>extra", "<gpx/><gpx/>",
    "<?xml broken?><gpx/>", "<gpx a='1'a='2'/>", "<gpx a=2/>", "<gpx a='<'/>",
    "<gpx a='1' a='2'/>", "<x:gpx/>", "<gpx xmlns:a='u' xmlns:b='u' a:n='1' b:n='2'/>",
    start + "<name>unterminated</gpx>", start + "<!-- a--b --></gpx>",
    start + "<![CDATA[broken</gpx>", start + "]]></gpx>", start + "\0</gpx>",
    start + "&unknown;</gpx>", start + "&#xD800;</gpx>", start + "&#1114112;</gpx>",
    start + "&</gpx>",
  ]) rejects(xml, "INVALID_XML");
});

test("rejects DTDs and custom entities, including external references", () => {
  for (const declaration of [
    '<!DOCTYPE gpx SYSTEM "https://example.invalid/gpx.dtd">',
    '<!DOCTYPE gpx [<!ENTITY sample "text">]>',
    '<!DOCTYPE gpx [<!ENTITY sample SYSTEM "https://example.invalid/sample">]>',
  ]) rejects(declaration + "<gpx><name>&sample;</name></gpx>", "INVALID_XML");
});

test("limits UTF-8 size, depth, attributes and point count", () => {
  rejects("<gpx>" + "é".repeat(2621440) + "</gpx>", "TOO_LARGE");
  rejects("<gpx>" + "<x>".repeat(64), "TOO_LARGE");
  rejects("<gpx" + Array.from({ length: 129 }, (_, i) => ` a${i}=""`).join("") + "/>", "TOO_LARGE");
  rejects("<gpx><rte>" + '<rtept lat="0" lon="0"/>'.repeat(100001) + "</rte></gpx>", "TOO_LARGE");
});
