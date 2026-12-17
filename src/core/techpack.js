// Parses a garment tech pack stored as a Confluence page (storage format XHTML)
// into a structured spec: points of measure with tolerances, bill of materials,
// construction requirements, revision log and header metadata.
//
// The parser is header-driven rather than position-driven, so it accepts the
// way real product teams lay out their pages (extra columns, different column
// order, separate or combined +/- tolerance columns, units in headers, etc.).

import { parse } from 'node-html-parser';
import { normaliseUnit, parseNumber } from './units.js';
import { parseConstructionRequirement } from './construction.js';

const SIZE_PATTERN = /^(XXXS|XXS|XS|S|M|L|XL|XXL|XXXL|[2-5]XL|OS|\d{1,2}(?:\/\d{1,2})?)$/i;

export function isSizeLabel(label) {
  return SIZE_PATTERN.test(cleanSizeLabel(label));
}

// "M (cm)" -> "M", "Size 34" -> "34"
export function cleanSizeLabel(label) {
  return String(label || '')
    .replace(/\(.*?\)/g, '')
    .replace(/^size\s+/i, '')
    .trim()
    .toUpperCase();
}

function cellText(el) {
  return el.text.replace(/ /g, ' ').replace(/\s+/g, ' ').trim();
}

// Extract tables as rows of strings. Each table also remembers the nearest
// preceding heading, which helps disambiguate.
export function storageTables(storage) {
  const root = parse(`<root>${storage || ''}</root>`, { comment: false });
  const tables = [];
  let lastHeading = '';
  const walk = (node) => {
    for (const child of node.childNodes || []) {
      if (child.nodeType !== 1) continue;
      const tag = child.rawTagName?.toLowerCase();
      if (/^h[1-6]$/.test(tag)) {
        lastHeading = cellText(child);
        continue;
      }
      if (tag === 'table') {
        const rows = child
          .querySelectorAll('tr')
          .map((tr) => tr.childNodes.filter((c) => c.nodeType === 1 && /^t[hd]$/i.test(c.rawTagName)).map(cellText))
          .filter((r) => r.length && r.some((c) => c !== ''));
        tables.push({ heading: lastHeading, rows });
        continue;
      }
      walk(child);
    }
  };
  walk(root);
  return tables;
}

const norm = (s) => String(s || '').toLowerCase().replace(/[^a-z0-9+\-−±#]/g, ' ').replace(/\s+/g, ' ').trim();

function findCol(header, patterns) {
  const h = header.map(norm);
  for (const p of patterns) {
    const idx = h.findIndex((c) => p.test(c));
    if (idx !== -1) return idx;
  }
  return -1;
}

function classify(table) {
  const header = table.rows[0] || [];
  const h = header.map(norm);
  const heading = norm(table.heading);
  const sizeCols = header.filter((c) => isSizeLabel(c)).length;
  const has = (re) => h.some((c) => re.test(c));
  if (sizeCols >= 1 && (has(/^(pom|code|ref|#|id)$/) || has(/point of measure|measurement|description/)) && sizeCols >= 2) return 'pom';
  if (sizeCols >= 2 && /measure|pom|spec/.test(heading)) return 'pom';
  if (has(/^rev/) && has(/change|description|summary/)) return 'revisions';
  if (has(/component|item|trim|placement/) && has(/material|description|fabric|supplier|composition/)) return 'bom';
  if (/bill of materials|\bbom\b/.test(heading) && has(/material|supplier|component/)) return 'bom';
  if (has(/area|operation|seam|location|construction/) && has(/requirement|spec|specification|detail|instruction|method/)) return 'construction';
  if (header.length === 2) return 'meta';
  return 'unknown';
}

function tolColumns(header) {
  const h = header.map((c) => String(c).toLowerCase());
  let minus = -1;
  let plus = -1;
  let both = -1;
  h.forEach((c, i) => {
    if (!/tol/.test(c)) return;
    if (/[-−–]|minus|\(-\)/.test(c) && !/[+±]/.test(c)) minus = i;
    else if (/\+|plus/.test(c) && !/±/.test(c)) plus = i;
    else both = i;
  });
  return { minus, plus, both };
}

function unitFromText(s) {
  const m = String(s || '').match(/\((cm|mm|in|inch|inches)\)|\b(cm|mm|inches|inch)\b/i);
  return m ? normaliseUnit(m[1] || m[2]) : null;
}

function parsePomTable(rows, fallbackUnit) {
  const header = rows[0];
  const codeCol = findCol(header, [/^(pom|code|ref|#|id)$/, /pom|code/]);
  const nameCol = findCol(header, [/point of measure/, /description/, /measurement/, /^name$/]);
  const tol = tolColumns(header);
  const sizeIdx = header
    .map((c, i) => ({ label: cleanSizeLabel(c), i }))
    .filter(({ label, i }) => i !== codeCol && i !== nameCol && SIZE_PATTERN.test(label));
  const unit = header.map(unitFromText).find(Boolean) || fallbackUnit || 'cm';
  const poms = [];
  for (const row of rows.slice(1)) {
    const code = codeCol >= 0 ? (row[codeCol] || '').trim() : '';
    const name = nameCol >= 0 ? (row[nameCol] || '').trim() : '';
    if (!code && !name) continue;
    let tolMinus = null;
    let tolPlus = null;
    if (tol.both >= 0) tolMinus = tolPlus = parseNumber(row[tol.both]);
    if (tol.minus >= 0) tolMinus = parseNumber(row[tol.minus]);
    if (tol.plus >= 0) tolPlus = parseNumber(row[tol.plus]);
    if (tolMinus === null && tolPlus !== null) tolMinus = tolPlus;
    if (tolPlus === null && tolMinus !== null) tolPlus = tolMinus;
    const specs = {};
    for (const { label, i } of sizeIdx) {
      const v = parseNumber(row[i]);
      if (v !== null) specs[label] = v;
    }
    if (!Object.keys(specs).length) continue;
    poms.push({
      code: code || name,
      name: name || code,
      tolMinus: tolMinus ?? 0,
      tolPlus: tolPlus ?? 0,
      specs,
    });
  }
  return { unit, sizes: sizeIdx.map((s) => s.label), poms };
}

function parseBomTable(rows) {
  const header = rows[0];
  const cols = {
    component: findCol(header, [/component/, /^item$/, /trim/, /placement/, /^part/]),
    material: findCol(header, [/material/, /description/, /fabric/, /composition/]),
    supplier: findCol(header, [/supplier/, /vendor/, /mill/]),
    code: findCol(header, [/ref|code|article|art no|sku/]),
    color: findCol(header, [/colou?r/]),
    qty: findCol(header, [/qty|quantity|consumption/]),
  };
  if (cols.code === cols.component) cols.code = -1;
  const get = (row, k) => (cols[k] >= 0 ? (row[cols[k]] || '').trim() : '');
  return rows
    .slice(1)
    .map((row) => ({
      component: get(row, 'component'),
      material: get(row, 'material'),
      supplier: get(row, 'supplier'),
      code: get(row, 'code'),
      color: get(row, 'color'),
      qty: get(row, 'qty'),
    }))
    .filter((b) => b.component || b.material);
}

function parseConstructionTable(rows) {
  const header = rows[0];
  const areaCol = findCol(header, [/area/, /operation/, /location/, /seam/, /construction/]);
  const reqCol = findCol(header, [/requirement/, /specification/, /^spec/, /detail/, /instruction/, /method/]);
  return rows
    .slice(1)
    .map((row) => {
      const area = (row[areaCol] || '').trim();
      const requirement = (row[reqCol] || '').trim();
      return { area, requirement, checks: parseConstructionRequirement(requirement) };
    })
    .filter((c) => c.area && c.requirement);
}

function parseRevisionTable(rows) {
  const header = rows[0];
  const revCol = findCol(header, [/^rev/]);
  const dateCol = findCol(header, [/date/]);
  const changeCol = findCol(header, [/change/, /description/, /summary/]);
  const byCol = findCol(header, [/^by$/, /author/, /owner/]);
  return rows.slice(1).map((row) => ({
    rev: row[revCol] || '',
    date: dateCol >= 0 ? row[dateCol] || '' : '',
    change: changeCol >= 0 ? row[changeCol] || '' : '',
    by: byCol >= 0 ? row[byCol] || '' : '',
  }));
}

const META_KEYS = [
  ['styleNo', /style\s*(no|number|#|code|id)|^style$/],
  ['styleName', /style name|product name|^name$/],
  ['season', /season/],
  ['baseSize', /base size|sample size|base/],
  ['unit', /unit/],
  ['factory', /factory|vendor|manufacturer/],
  ['version', /spec version|version|revision/],
  ['fit', /^fit/],
  ['fabric', /main fabric|fabric|shell/],
  ['category', /category|product type/],
];

function parseMeta(rows) {
  const meta = {};
  for (const [k, v] of rows) {
    const key = norm(k);
    const hit = META_KEYS.find(([, re]) => re.test(key));
    if (hit && meta[hit[0]] === undefined) meta[hit[0]] = (v || '').trim();
  }
  return meta;
}

export function parseTechPack(storage, { title = '' } = {}) {
  const tables = storageTables(storage);
  const result = {
    title,
    meta: {},
    unit: 'cm',
    sizes: [],
    poms: [],
    bom: [],
    construction: [],
    revisions: [],
    warnings: [],
  };
  const pomTables = [];
  for (const t of tables) {
    if (!t.rows.length) continue;
    const kind = classify(t);
    if (kind === 'meta') Object.assign(result.meta, { ...parseMeta(t.rows), ...result.meta });
    else if (kind === 'pom') pomTables.push(t.rows);
    else if (kind === 'bom') result.bom.push(...parseBomTable(t.rows));
    else if (kind === 'construction') result.construction.push(...parseConstructionTable(t.rows));
    else if (kind === 'revisions') result.revisions.push(...parseRevisionTable(t.rows));
  }
  const metaUnit = normaliseUnit(result.meta.unit) || unitFromText(result.meta.unit);
  for (const rows of pomTables) {
    const parsed = parsePomTable(rows, metaUnit);
    result.unit = parsed.unit;
    result.poms.push(...parsed.poms);
    for (const s of parsed.sizes) if (!result.sizes.includes(s)) result.sizes.push(s);
  }
  if (metaUnit) result.unit = metaUnit;
  if (result.meta.baseSize) result.meta.baseSize = cleanSizeLabel(result.meta.baseSize);
  if (!result.poms.length) result.warnings.push('No points-of-measure table found (needs a POM/Code column and size columns).');
  if (!result.bom.length) result.warnings.push('No bill of materials table found.');
  if (!result.construction.length) result.warnings.push('No construction table found.');
  return result;
}

export function pomByCode(techpack) {
  const map = new Map();
  for (const p of techpack.poms) map.set(p.code.toUpperCase(), p);
  return map;
}
