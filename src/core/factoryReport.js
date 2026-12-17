// Extracts what the factory actually reported for a sample round from a Jira
// issue: measurement tables (wide or long layout), inline measurements in
// comments, a "materials used" table, and free-text statements.

import { adfTables, adfToText } from './adf.js';
import { cleanSizeLabel, isSizeLabel } from './techpack.js';
import { convert, normaliseUnit, parseNumber } from './units.js';

const norm = (s) => String(s || '').toLowerCase().trim();

function stripTables(node) {
  if (!node || typeof node !== 'object') return node;
  if (Array.isArray(node)) return node.filter((n) => n?.type !== 'table').map(stripTables);
  if (node.type === 'table') return null;
  return node.content ? { ...node, content: stripTables(node.content) } : node;
}

// Speaker labels such as "Lumen QC:" or "Note:" at the start of a line.
const SPEAKER_LABEL = /^\s*[A-Za-z][A-Za-z .&()'’-]{0,40}:\s+(?=\S)/;
const FOLLOW_UP = /^(please|kindly|pls)\s+(advise|confirm|approve|reply)\b[^.?!]*[.?!]?$/i;

export function splitStatements(textValue) {
  return String(textValue || '')
    .split(/\n+/)
    .flatMap((line) => {
      const label = line.match(SPEAKER_LABEL);
      const body = label && label[0].trim().split(/\s+/).length <= 5 ? line.slice(label[0].length) : line;
      const parts = body.split(/(?<=[.!?])\s+(?=[A-Z0-9"“(])/).map((s) => s.replace(/\s+/g, ' ').trim());
      const merged = [];
      for (const p of parts) {
        if (merged.length && FOLLOW_UP.test(p)) merged[merged.length - 1] += ` ${p}`;
        else merged.push(p);
      }
      return merged;
    })
    .filter((s) => s.length > 3);
}

function headerUnit(header) {
  for (const h of header) {
    const m = String(h).match(/\((cm|mm|in|inch|inches)\)|\b(cm|mm|inches)\b/i);
    if (m) return normaliseUnit(m[1] || m[2]);
  }
  return null;
}

function codeColumn(header) {
  return header.findIndex((h) => /^(pom|code|ref|#|id|pom code|pom #)$/i.test(norm(h)) || /\bpom\b/i.test(h));
}

function parseMeasurementTable(rows, ctx) {
  const header = rows[0] || [];
  const codeCol = codeColumn(header);
  const nameCol = header.findIndex((h) => /point of measure|description|measurement$/i.test(h));
  const keyCol = codeCol >= 0 ? codeCol : nameCol;
  if (keyCol < 0) return [];
  const unit = headerUnit(header) || ctx.unit;
  const out = [];
  const sizeCol = header.findIndex((h) => /^size$/i.test(norm(h)));
  const measuredCol = header.findIndex((h) => /measured|actual|sample|result|reading|found/i.test(h));
  const resolve = (row) => ctx.resolvePom(row[codeCol] || '', row[nameCol] || '');

  if (measuredCol >= 0) {
    // Long layout: one row per POM (and optional size column).
    for (const row of rows.slice(1)) {
      const pom = resolve(row);
      if (!pom) continue;
      const size = sizeCol >= 0 && row[sizeCol] ? cleanSizeLabel(row[sizeCol]) : ctx.sampleSize;
      const value = parseNumber(row[measuredCol]);
      if (value === null) continue;
      const cellUnit = normaliseUnit((String(row[measuredCol]).match(/(cm|mm|in|")\s*$/i) || [])[1]);
      out.push({ code: pom.code, size, value: convert(value, cellUnit || unit, ctx.unit), raw: row[measuredCol] });
    }
    return out;
  }

  // Wide layout: POM rows x size columns.
  const sizeCols = header
    .map((h, i) => ({ size: cleanSizeLabel(h), i, h }))
    .filter(({ h, i }) => i !== keyCol && isSizeLabel(h) && !/spec|tol|diff|dev|target/i.test(h));
  if (!sizeCols.length) return [];
  for (const row of rows.slice(1)) {
    const pom = resolve(row);
    if (!pom) continue;
    for (const { size, i } of sizeCols) {
      const value = parseNumber(row[i]);
      if (value === null) continue;
      out.push({ code: pom.code, size, value: convert(value, unit, ctx.unit), raw: row[i] });
    }
  }
  return out;
}

function escapeRe(s) {
  return s.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
}

// Inline measurements such as "A1 chest width (M): 57.5 cm" or "B2 M = 72".
function parseInlineMeasurements(statement, ctx) {
  const anchors = [];
  for (const pom of ctx.poms) {
    const codeRe = new RegExp(`(^|[^A-Za-z0-9])(${escapeRe(pom.code)})(?![A-Za-z0-9])`, 'g');
    for (const m of statement.matchAll(codeRe)) anchors.push({ index: m.index + m[1].length, len: m[2].length, pom });
    if (pom.name && pom.name.length > 4) {
      const nameRe = new RegExp(escapeRe(pom.name), 'gi');
      for (const m of statement.matchAll(nameRe)) anchors.push({ index: m.index, len: m[0].length, pom });
    }
  }
  if (!anchors.length) return [];
  anchors.sort((a, b) => a.index - b.index);
  // Collapse anchors pointing at the same POM that overlap/adjoin ("A1 Chest width").
  const merged = [];
  for (const a of anchors) {
    const last = merged[merged.length - 1];
    if (last && last.pom === a.pom && a.index <= last.end + 3) {
      last.end = Math.max(last.end, a.index + a.len);
    } else if (!last || a.index >= last.end) {
      merged.push({ ...a, end: a.index + a.len });
    }
  }
  const out = [];
  merged.forEach((a, k) => {
    const segEnd = k + 1 < merged.length ? merged[k + 1].index : statement.length;
    const seg = statement.slice(a.end, segEnd);
    const sizeAlt = ctx.sizes.map(escapeRe).join('|');
    const sizeMatch = sizeAlt
      ? seg.match(new RegExp(`(?:size\\s+|\\(|\\b)(${sizeAlt})(?:\\)|\\b)(?!\\s*(?:cm|mm|in|"|spi))`))
      : null;
    const size = sizeMatch ? cleanSizeLabel(sizeMatch[1]) : ctx.sampleSize;
    const spec = a.pom.specs[size];
    const searchFrom = sizeMatch ? seg.slice(sizeMatch.index + sizeMatch[0].length) : seg;
    let best = null;
    for (const m of searchFrom.matchAll(/(-?\d+(?:[.,]\d+)?(?:\s+\d\/\d)?)\s*(cm|mm|inches|inch|in\b|")?/gi)) {
      const v = parseNumber(m[1]);
      if (v === null) continue;
      const unit = normaliseUnit(m[2]) || ctx.unit;
      const value = convert(v, unit, ctx.unit);
      if (spec === undefined) {
        best = best || { value, raw: m[0].trim() };
        continue;
      }
      const rel = Math.abs(value - spec) / spec;
      if (rel <= 0.35 && (!best || rel < best.rel)) best = { value, rel, raw: m[0].trim() };
    }
    if (best) out.push({ code: a.pom.code, size, value: best.value, raw: best.raw });
  });
  return out;
}

function parseMaterialsTable(rows) {
  const header = rows[0] || [];
  const comp = header.findIndex((h) => /component|item|trim|part/i.test(h));
  const used = header.findIndex((h) => /used|actual|supplied|sample|fitted/i.test(h));
  if (comp < 0 || used < 0 || comp === used) return [];
  return rows
    .slice(1)
    .map((r) => ({ component: r[comp] || '', used: r[used] || '' }))
    .filter((r) => r.component && r.used);
}

export function detectSampleSize(textValue, techpack) {
  const m = String(textValue || '').match(/sample size\s*[:=-]?\s*([A-Za-z0-9/]+)/i);
  if (m && isSizeLabel(m[1])) return cleanSizeLabel(m[1]);
  if (techpack.meta?.baseSize && isSizeLabel(techpack.meta.baseSize)) return cleanSizeLabel(techpack.meta.baseSize);
  return techpack.sizes.includes('M') ? 'M' : techpack.sizes[Math.floor(techpack.sizes.length / 2)] || 'M';
}

export function detectRound(summary, fallback = null) {
  const m = String(summary || '').match(/\bround\s*#?\s*(\d+)|\bR(\d+)\b/i);
  return m ? Number(m[1] || m[2]) : fallback;
}

/**
 * @param sources ordered oldest -> newest: [{ id, kind, author, created, adf }]
 */
export function extractFactoryReport(sources, techpack) {
  const descriptionText = sources.filter((s) => s.kind === 'description').map((s) => adfToText(s.adf)).join('\n');
  const sampleSize = detectSampleSize(descriptionText, techpack);
  const poms = techpack.poms;
  const byCode = new Map(poms.map((p) => [p.code.toUpperCase(), p]));
  const byName = new Map(poms.map((p) => [p.name.toLowerCase(), p]));
  const ctx = {
    unit: techpack.unit || 'cm',
    sampleSize,
    sizes: techpack.sizes,
    poms,
    resolvePom: (code, name) => byCode.get(String(code).trim().toUpperCase()) || byName.get(String(name).trim().toLowerCase()) || null,
  };

  const measurements = new Map(); // `${code}|${size}` -> latest reading
  const history = [];
  const materials = [];
  const statements = [];

  for (const src of sources) {
    const meta = { sourceId: src.id, kind: src.kind, author: src.author || null, created: src.created || null };
    for (const rows of adfTables(src.adf)) {
      for (const r of parseMeasurementTable(rows, ctx)) {
        const reading = { ...r, ...meta, via: 'table' };
        measurements.set(`${r.code}|${r.size}`, reading);
        history.push(reading);
      }
      for (const m of parseMaterialsTable(rows)) materials.push({ ...m, ...meta });
    }
    const prose = adfToText(stripTables(src.adf));
    for (const sentence of splitStatements(prose)) {
      statements.push({ text: sentence, ...meta });
      for (const r of parseInlineMeasurements(sentence, ctx)) {
        const reading = { ...r, ...meta, via: 'text', quote: sentence };
        measurements.set(`${r.code}|${r.size}`, reading);
        history.push(reading);
      }
    }
  }

  return {
    sampleSize,
    measurements: [...measurements.values()],
    history,
    materials,
    statements,
  };
}
