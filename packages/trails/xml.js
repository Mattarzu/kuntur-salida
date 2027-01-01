import { TrailError } from "./error.js";

const MAX_BYTES = 5 * 1024 * 1024;
const XML_NS = "http://www.w3.org/XML/1998/namespace";
const XMLNS_NS = "http://www.w3.org/2000/xmlns/";
const entities = new Map([
  ["amp", "&"], ["quot", '"'], ["apos", "'"], ["gt", ">"], ["lt", "<"],
]);
const invalidChar = /[^\t\n\r\u0020-\uD7FF\uE000-\uFFFD\u{10000}-\u{10FFFF}]/u;
const whitespace = /[ \t\r\n]*/y;
// XML 1.0 (Fifth Edition), productions [4] and [4a]. Reserve ':' for the
// separator between the namespace prefix and the local name.
const nameStart = "A-Z_a-z\u00c0-\u00d6\u00d8-\u00f6\u00f8-\u02ff" +
  "\u0370-\u037d\u037f-\u1fff\u200c-\u200d\u2070-\u218f\u2c00-\u2fef" +
  "\u3001-\ud7ff\uf900-\ufdcf\ufdf0-\ufffd\u{10000}-\u{effff}";
const nameChar = nameStart + "0-9.\u00b7\u0300-\u036f\u203f-\u2040-";
const ncName = `[${nameStart}][${nameChar}]*`;
const qualifiedName = new RegExp(`${ncName}(?::${ncName})?`, "uy");
const declaration = /^<\?xml[ \t\r\n]+version[ \t\r\n]*=[ \t\r\n]*(["'])1\.0\1(?:[ \t\r\n]+encoding[ \t\r\n]*=[ \t\r\n]*(["'])[A-Za-z][\w.-]*\2)?(?:[ \t\r\n]+standalone[ \t\r\n]*=[ \t\r\n]*(["'])(?:yes|no)\3)?[ \t\r\n]*\?>/;

function invalid(reason) {
  throw new TrailError("INVALID_XML", reason);
}

function decode(text) {
  // A single pass. References can never introduce markup or another reference.
  if (!text.includes("&")) return text;
  return text.replace(/&(?:([a-z]+|#\d+|#x[0-9a-fA-F]+);)?/g, (_, name) => {
    if (entities.has(name)) return entities.get(name);
    if (!name?.startsWith("#")) invalid("Unknown or incomplete XML reference.");
    const code = name[1] === "x" ? parseInt(name.slice(2), 16) : Number(name.slice(1));
    if (code > 0x10ffff || invalidChar.test(String.fromCodePoint(code))) {
      invalid("Invalid XML character reference.");
    }
    return String.fromCodePoint(code);
  });
}

function resolve(tag, namespaces) {
  const [prefix, local] = tag.split(":");
  if (!local) return { name: prefix, ns: namespaces[""] ?? "" };
  if (!namespaces[prefix]) invalid("Undeclared XML namespace prefix.");
  return { name: local, ns: namespaces[prefix] };
}

function bind(namespaces, prefix, uri) {
  if (prefix === "xmlns" || uri === XMLNS_NS || (prefix && !uri) ||
      (prefix === "xml") !== (uri === XML_NS)) {
    invalid("Invalid XML namespace binding.");
  }
  namespaces[prefix] = uri;
}

// Stream start tags, character data and end tags (null). Retain only the open
// elements and their namespace scopes, including inside ignored GPX extensions.
export function* readXml(source) {
  if (typeof source !== "string") invalid("Expected GPX XML as a string.");
  if (source.length > MAX_BYTES || new TextEncoder().encode(source).length > MAX_BYTES) {
    throw new TrailError("TOO_LARGE", "GPX exceeds 5 MiB.");
  }
  if (invalidChar.test(source)) invalid("Invalid XML character.");
  const xml = source.replace(/^\uFEFF/, "").replace(/\r\n?/g, "\n");
  let i = xml.match(declaration)?.[0].length ?? 0;
  let seenRoot = false;
  const stack = [];
  const base = Object.assign(Object.create(null), { xml: XML_NS });

  function read(pattern) {
    pattern.lastIndex = i;
    const match = pattern.exec(xml);
    if (!match) invalid(`Expected XML name at offset ${i}.`);
    i = pattern.lastIndex;
    return match[0];
  }

  function until(delimiter) {
    const end = xml.indexOf(delimiter, i);
    if (end < 0) invalid(`Missing XML delimiter ${delimiter}.`);
    const value = xml.slice(i, end);
    i = end + delimiter.length;
    return value;
  }

  while (i < xml.length) {
    if (xml[i] !== "<") {
      const next = xml.indexOf("<", i);
      const text = xml.slice(i, next < 0 ? xml.length : next);
      i += text.length;
      if (text.includes("]]>")) invalid("Unexpected CDATA terminator.");
      if (stack.length) yield decode(text);
      else if (/[^ \t\n]/.test(text)) invalid("Text outside the root element.");
      continue;
    }
    i++;
    if (xml.startsWith("!--", i)) {
      i += 3;
      const comment = until("-->");
      if (comment.includes("--") || comment.endsWith("-")) invalid("Invalid XML comment.");
      continue;
    }
    if (xml.startsWith("![CDATA[", i) && stack.length) {
      i += 8;
      yield until("]]>");
      continue;
    }
    if (xml[i] === "!") invalid("DOCTYPE and other declarations are unsupported.");
    if (xml[i] === "?") {
      i++;
      const target = read(qualifiedName);
      if (target.toLowerCase() === "xml" || (!read(whitespace) && !xml.startsWith("?>", i))) {
        invalid("Invalid XML declaration or processing instruction.");
      }
      until("?>");
      continue;
    }
    if (xml[i] === "/") {
      i++;
      const tag = read(qualifiedName);
      read(whitespace);
      if (stack.pop()?.tag !== tag || xml[i++] !== ">") invalid("Mismatched XML end tag.");
      yield null;
      continue;
    }

    if (!stack.length && seenRoot) invalid("Multiple root elements.");
    if (stack.length >= 64) throw new TrailError("TOO_LARGE", "XML nesting exceeds 64 levels.");
    seenRoot = true;
    const tag = read(qualifiedName);
    const namespaces = Object.create(stack.at(-1)?.namespaces ?? base);
    const attrs = Object.create(null);
    let count = 0;
    while (true) {
      const space = read(whitespace);
      if (xml[i] === "/" || xml[i] === ">") break;
      if (!space) invalid("Expected whitespace before attribute.");
      if (++count > 128) throw new TrailError("TOO_LARGE", "Too many XML attributes.");
      const key = read(qualifiedName);
      if (key in attrs) invalid("Duplicate XML attribute.");
      read(whitespace);
      if (xml[i++] !== "=") invalid("Expected equals sign after attribute name.");
      read(whitespace);
      const quote = xml[i++];
      if (quote !== '"' && quote !== "'") invalid("Expected quoted XML attribute.");
      const raw = until(quote);
      if (raw.includes("<")) invalid("Invalid character in XML attribute.");
      attrs[key] = decode(raw.replace(/[\t\n]/g, " "));
      if (key === "xmlns" || key.startsWith("xmlns:")) {
        bind(namespaces, key.slice(6), attrs[key]);
      }
    }
    // Prefixes may be declared after use in the same start tag. Group names
    // by URI without copying a potentially long URI for every attribute.
    const expanded = new Map();
    for (const key of Object.keys(attrs)) {
      if (!key.includes(":") || key.startsWith("xmlns:")) continue;
      const { name, ns } = resolve(key, namespaces);
      if (!expanded.has(ns)) expanded.set(ns, new Set());
      const names = expanded.get(ns);
      if (names.has(name)) invalid("Duplicate namespaced attribute.");
      names.add(name);
    }
    const empty = xml[i] === "/";
    if (empty) i++;
    if (xml[i++] !== ">") invalid("Unclosed XML start tag.");
    yield { ...resolve(tag, namespaces), attrs };
    if (empty) yield null;
    else stack.push({ tag, namespaces });
  }
  if (stack.length || !seenRoot) invalid("Incomplete XML document.");
}
