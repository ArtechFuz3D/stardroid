import fs from "node:fs";
import path from "node:path";

const ASSETS_DIR = path.resolve("stardroid-v1/app/src/main/assets");
const VALUES_DIR = path.resolve("stardroid-v1/app/src/main/res/values");
const OUT_DIR = path.resolve("public/data");

function decodeXmlEntities(str) {
  return str
    .replace(/\\'/g, "'")
    .replace(/\\"/g, '"')
    .replace(/\\n/g, "\n")
    .replace(/&amp;/g, "&")
    .replace(/&lt;/g, "<")
    .replace(/&gt;/g, ">")
    .replace(/&quot;/g, '"')
    .replace(/&apos;/g, "'");
}

function parseStringsXml(filePath) {
  const map = new Map();
  if (!fs.existsSync(filePath)) return map;
  const xml = fs.readFileSync(filePath, "utf8");
  const re = /<string\s+name="([^"]+)"[^>]*>([\s\S]*?)<\/string>/g;
  let match;
  while ((match = re.exec(xml)) !== null) {
    map.set(match[1], decodeXmlEntities(match[2].trim()));
  }
  return map;
}

function readVarint(buf, offset) {
  let result = 0;
  let shift = 0;
  let i = offset;
  while (i < buf.length) {
    const byte = buf[i++];
    result |= (byte & 0x7f) << shift;
    if ((byte & 0x80) === 0) return [result >>> 0, i];
    shift += 7;
  }
  return [result >>> 0, i];
}

function parseCoords(buf, start, end) {
  let i = start;
  let ra = 0;
  let dec = 0;
  while (i < end) {
    const [tag, next] = readVarint(buf, i);
    i = next;
    const fn = tag >>> 3;
    const wt = tag & 7;
    if (wt === 5) {
      const val = buf.readFloatLE(i);
      i += 4;
      if (fn === 1) ra = Number(val.toFixed(4));
      if (fn === 2) dec = Number(val.toFixed(4));
    } else {
      i = skipField(buf, i, wt);
    }
  }
  return { ra, dec };
}

function skipField(buf, i, wt) {
  if (wt === 0) {
    return readVarint(buf, i)[1];
  }
  if (wt === 1) return i + 8;
  if (wt === 2) {
    const [len, next] = readVarint(buf, i);
    return next + len;
  }
  if (wt === 5) return i + 4;
  return buf.length;
}

function parsePoint(buf, start, end) {
  let i = start;
  let ra = 0;
  let dec = 0;
  let color = 0xffffffff;
  let size = 1;
  let shape = 0;
  while (i < end) {
    const [tag, next] = readVarint(buf, i);
    i = next;
    const fn = tag >>> 3;
    const wt = tag & 7;
    if (fn === 1 && wt === 2) {
      const [len, s] = readVarint(buf, i);
      const c = parseCoords(buf, s, s + len);
      ra = c.ra;
      dec = c.dec;
      i = s + len;
    } else if (fn === 2 && wt === 0) {
      [color, i] = readVarint(buf, i);
    } else if (fn === 3 && wt === 0) {
      [size, i] = readVarint(buf, i);
    } else if (fn === 4 && wt === 0) {
      [shape, i] = readVarint(buf, i);
    } else {
      i = skipField(buf, i, wt);
    }
  }
  return { ra, dec, color, size, shape };
}

function parseLabel(buf, start, end) {
  let i = start;
  let ra = 0;
  let dec = 0;
  let stringId = "";
  while (i < end) {
    const [tag, next] = readVarint(buf, i);
    i = next;
    const fn = tag >>> 3;
    const wt = tag & 7;
    if (fn === 1 && wt === 2) {
      const [len, s] = readVarint(buf, i);
      const c = parseCoords(buf, s, s + len);
      ra = c.ra;
      dec = c.dec;
      i = s + len;
    } else if (fn === 6 && wt === 2) {
      const [len, s] = readVarint(buf, i);
      stringId = buf.toString("utf8", s, s + len);
      i = s + len;
    } else {
      i = skipField(buf, i, wt);
    }
  }
  return { ra, dec, stringId };
}

function parseLine(buf, start, end) {
  let i = start;
  const vertices = [];
  while (i < end) {
    const [tag, next] = readVarint(buf, i);
    i = next;
    const fn = tag >>> 3;
    const wt = tag & 7;
    if (fn === 3 && wt === 2) {
      const [len, s] = readVarint(buf, i);
      vertices.push(parseCoords(buf, s, s + len));
      i = s + len;
    } else {
      i = skipField(buf, i, wt);
    }
  }
  return vertices;
}

function parseSource(buf, start, end) {
  let i = start;
  let searchLocation = null;
  const points = [];
  const labels = [];
  const lines = [];
  const nameIds = [];
  while (i < end) {
    const [tag, next] = readVarint(buf, i);
    i = next;
    const fn = tag >>> 3;
    const wt = tag & 7;
    if (wt === 2) {
      const [len, s] = readVarint(buf, i);
      const subEnd = s + len;
      if (fn === 2) searchLocation = parseCoords(buf, s, subEnd);
      else if (fn === 5) points.push(parsePoint(buf, s, subEnd));
      else if (fn === 6) labels.push(parseLabel(buf, s, subEnd));
      else if (fn === 7) lines.push(parseLine(buf, s, subEnd));
      else if (fn === 8) nameIds.push(buf.toString("utf8", s, subEnd));
      i = subEnd;
    } else {
      i = skipField(buf, i, wt);
    }
  }
  return { searchLocation, points, labels, lines, nameIds };
}

function parseSourcesFile(filename) {
  const buf = fs.readFileSync(path.join(ASSETS_DIR, filename));
  const sources = [];
  let i = 0;
  while (i < buf.length) {
    const [tag, next] = readVarint(buf, i);
    i = next;
    const fn = tag >>> 3;
    const wt = tag & 7;
    if (fn === 1 && wt === 2) {
      const [len, s] = readVarint(buf, i);
      sources.push(parseSource(buf, s, s + len));
      i = s + len;
    } else {
      i = skipField(buf, i, wt);
    }
  }
  return sources;
}

const strings = new Map([
  ...parseStringsXml(path.join(VALUES_DIR, "strings.xml")),
  ...parseStringsXml(path.join(VALUES_DIR, "celestial_objects.xml")),
  ...parseStringsXml(path.join(VALUES_DIR, "celestial_info_cards.xml")),
]);

const resolve = (key) => (key ? strings.get(key) ?? key.replace(/_/g, " ") : "");

const SHAPE_NAMES = [
  "circle",
  "star",
  "open_cluster",
  "globular_cluster",
  "diffuse_nebula",
  "planetary_nebula",
  "supernova_remnant",
  "galaxy",
  "other",
];

function argbToHex(color) {
  return `#${(color & 0xffffff).toString(16).padStart(6, "0")}`;
}

fs.mkdirSync(OUT_DIR, { recursive: true });

// 1. Stars
const starSources = parseSourcesFile("stars.binary");
const stars = [];
for (const src of starSources) {
  const pt = src.points[0];
  if (!pt) continue;
  const labelId = src.labels[0]?.stringId ?? src.nameIds[0] ?? "";
  const id = labelId || "";
  const name = labelId ? resolve(labelId) : "";
  const aliases = src.nameIds.map((k) => resolve(k)).filter(Boolean);
  stars.push({
    id,
    name,
    aliases,
    ra: pt.ra,
    dec: pt.dec,
    size: pt.size,
    color: argbToHex(pt.color),
  });
}
fs.writeFileSync(path.join(OUT_DIR, "stars.json"), JSON.stringify(stars));

// 2. Constellations
const conSources = parseSourcesFile("constellations.binary");
const constellations = [];
for (const src of conSources) {
  const id = src.labels[0]?.stringId ?? src.nameIds[0] ?? "";
  if (!id) continue;
  const center = src.labels[0] ?? src.searchLocation ?? { ra: 0, dec: 0 };
  constellations.push({
    id,
    name: resolve(id),
    ra: center.ra,
    dec: center.dec,
    lines: src.lines,
  });
}
fs.writeFileSync(path.join(OUT_DIR, "constellations.json"), JSON.stringify(constellations));

// 3. Deep Sky Objects
const dsoSources = parseSourcesFile("deep_sky_objects.binary");
const dsos = [];
for (const src of dsoSources) {
  const pt = src.points[0] ?? src.searchLocation;
  if (!pt) continue;
  const id = src.labels[0]?.stringId ?? src.nameIds[0] ?? "";
  if (!id) continue;
  const shape = src.points[0] ? SHAPE_NAMES[src.points[0].shape] ?? "other" : "other";
  const aliases = src.nameIds.map((k) => resolve(k)).filter(Boolean);
  dsos.push({
    id,
    name: resolve(id),
    aliases,
    ra: pt.ra,
    dec: pt.dec,
    shape,
  });
}
fs.writeFileSync(path.join(OUT_DIR, "deep_sky_objects.json"), JSON.stringify(dsos));

// 4. Educational Object Info Catalog (merged with coordinates when available)
const coordLookup = new Map();
for (const s of stars) if (s.id) coordLookup.set(s.id, { ra: s.ra, dec: s.dec });
for (const c of constellations) coordLookup.set(c.id, { ra: c.ra, dec: c.dec });
for (const d of dsos) coordLookup.set(d.id, { ra: d.ra, dec: d.dec });

const rawInfo = JSON.parse(fs.readFileSync(path.join(ASSETS_DIR, "object_info.json"), "utf8"));
const catalog = {};
for (const [id, entry] of Object.entries(rawInfo.objects)) {
  const imageKey = entry.imageKey;
  const imagePath =
    imageKey && fs.existsSync(path.join(ASSETS_DIR, "celestial_images", imageKey))
      ? `/celestial_images/${imageKey}`
      : null;
  const coords = coordLookup.get(id) ?? null;
  catalog[id] = {
    id,
    name: resolve(entry.nameKey ?? id),
    type: entry.type ?? "other",
    description: entry.descriptionKey ? strings.get(entry.descriptionKey) ?? "" : "",
    funFact: entry.funFactKey ? strings.get(entry.funFactKey) ?? "" : "",
    distance: entry.distanceKey ? strings.get(entry.distanceKey) ?? "" : "",
    size: entry.sizeKey ? strings.get(entry.sizeKey) ?? "" : "",
    mass: entry.massKey ? strings.get(entry.massKey) ?? "" : "",
    spectralClass: entry.spectralClass ?? "",
    magnitude: entry.magnitude ?? "",
    imageUrl: imagePath,
    imageCredit: entry.imageCredit ?? "",
    ra: coords?.ra ?? null,
    dec: coords?.dec ?? null,
  };
}
fs.writeFileSync(path.join(OUT_DIR, "catalog.json"), JSON.stringify(catalog));

console.log(
  `Extracted: ${stars.length} stars, ${constellations.length} constellations, ${dsos.length} DSOs, ${Object.keys(catalog).length} catalog objects.`,
);
