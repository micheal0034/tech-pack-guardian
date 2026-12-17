// Construction vocabulary: turns free-text construction requirements and
// factory statements into comparable checks (stitch density, seam allowance,
// stitch type, dimensions).

import { convert, parseNumber } from './units.js';

const STITCH_TYPES = [
  ['double needle', /\b(double|twin|2)[\s-]*needle\b/i],
  ['triple needle', /\b(triple|3)[\s-]*needle\b/i],
  ['single needle', /\b(single|1)[\s-]*needle\b/i],
  ['coverstitch', /\bcover[\s-]*stitch(ed)?\b/i],
  ['flatlock', /\bflat[\s-]*lock(ed)?\b/i],
  ['flat-felled', /\bflat[\s-]*fell(ed)?\b/i],
  ['overlock', /\b(overlock(ed)?|serge[dr]?|merrow(ed)?)\b/i],
  ['chainstitch', /\bchain[\s-]*stitch(ed)?\b/i],
  ['bartack', /\bbar[\s-]*tack(s|ed)?\b/i],
  ['blind hem', /\bblind[\s-]*(hem|stitch)(med|ed)?\b/i],
  ['bound seam', /\b(bound seams?|binding|bias[\s-]*bound)\b/i],
];

export function stitchTypesIn(textValue) {
  const found = [];
  for (const [name, re] of STITCH_TYPES) {
    if (re.test(textValue) && !found.includes(name)) found.push(name);
  }
  // "single needle" is implied-absent when "double needle" is also present via "twin"; keep both if literal.
  return found;
}

function spiIn(textValue) {
  const m = textValue.match(/(\d+(?:[.,]\d+)?)\s*(?:spi\b|stitches per inch|st\/in)/i) || textValue.match(/\bspi\s*(?:of|at|:|=)?\s*(\d+(?:[.,]\d+)?)/i);
  return m ? parseNumber(m[1]) : null;
}

function seamAllowanceIn(textValue) {
  const m =
    textValue.match(/seam allowances?\s*(?:of|is|:|=|at)?\s*(\d+(?:[.,]\d+)?)\s*(mm|cm|in(?:ch(?:es)?)?|")/i) ||
    textValue.match(/(\d+(?:[.,]\d+)?)\s*(mm|cm|in(?:ch(?:es)?)?|")\s*(?:seam allowance|s\/a\b|sa\b)/i);
  return m ? { value: parseNumber(m[1]), unit: m[2] } : null;
}

function dimensionIn(textValue) {
  // Skip the seam-allowance phrase so we don't double-count it.
  const stripped = textValue
    .replace(/seam allowances?\s*(?:of|is|:|=|at)?\s*\d+(?:[.,]\d+)?\s*(mm|cm)/gi, '')
    .replace(/\d+(?:[.,]\d+)?\s*(mm|cm)\s*(?:seam allowance|s\/a\b|sa\b)/gi, '');
  const m = stripped.match(/(\d+(?:[.,]\d+)?)\s*(mm|cm)\b/i);
  return m ? { value: parseNumber(m[1]), unit: m[2] } : null;
}

export function parseConstructionRequirement(requirement) {
  const checks = [];
  const t = String(requirement || '');
  const spi = spiIn(t);
  if (spi !== null) checks.push({ metric: 'spi', label: 'Stitch density', value: spi, unit: 'SPI' });
  const sa = seamAllowanceIn(t);
  if (sa) checks.push({ metric: 'seamAllowance', label: 'Seam allowance', value: convert(sa.value, sa.unit, 'mm'), unit: 'mm' });
  const dim = dimensionIn(t);
  if (dim) checks.push({ metric: 'dimension', label: 'Width / distance', value: convert(dim.value, dim.unit, 'mm'), unit: 'mm' });
  const types = stitchTypesIn(t);
  if (types.length) checks.push({ metric: 'stitchType', label: 'Stitch / seam type', value: types, unit: '' });
  return checks;
}

// Measures what a factory statement says for the same metrics.
// The part after "instead of X" names what was NOT done, so it is dropped
// before reading what the factory actually did.
export function stripNegatedClause(statement) {
  return String(statement || '').replace(/\b(instead of|rather than|in place of|not)\b[^.;,]*/gi, '');
}

export function readStatementMetrics(statement) {
  const t = stripNegatedClause(statement);
  const out = {};
  const spi = spiIn(t);
  if (spi !== null) out.spi = spi;
  const sa = seamAllowanceIn(t);
  if (sa) out.seamAllowance = convert(sa.value, sa.unit, 'mm');
  const dim = dimensionIn(t);
  if (dim) out.dimension = convert(dim.value, dim.unit, 'mm');
  const types = stitchTypesIn(t);
  if (types.length) out.stitchType = types;
  return out;
}

const STOP = new Set(['and', 'the', 'of', 'at', 'on', 'in', 'to', 'all', 'with', 'for', 'a', 'an', '&', 'seam', 'seams', 'construction', 'stitching']);

export function significantTokens(phrase) {
  return String(phrase || '')
    .toLowerCase()
    .replace(/[^a-z0-9\s]/g, ' ')
    .split(/\s+/)
    .filter((w) => w && !STOP.has(w))
    .map(singular);
}

function singular(w) {
  if (w.length > 4 && w.endsWith('ies')) return `${w.slice(0, -3)}y`;
  if (w.length > 3 && w.endsWith('es') && /(ch|sh|x|ss)es$/.test(w)) return w.slice(0, -2);
  if (w.length > 3 && w.endsWith('s') && !w.endsWith('ss')) return w.slice(0, -1);
  return w;
}

// Does a factory statement talk about this construction area?
export function mentionsArea(statement, area) {
  const areaTokens = significantTokens(area);
  if (!areaTokens.length) {
    // Area is only stop words (e.g. "Seams") — fall back to a literal check.
    return new RegExp(`\\b${String(area).toLowerCase().replace(/s$/, '')}`, 'i').test(statement);
  }
  const sTokens = new Set(significantTokens(statement));
  const hits = areaTokens.filter((t) => sTokens.has(t)).length;
  if (hits === areaTokens.length) return true;
  return areaTokens.length >= 3 && hits >= areaTokens.length - 1;
}

// Compares one construction requirement with a factory statement about the same area.
export function compareConstruction(requirementChecks, statementMetrics) {
  const mismatches = [];
  for (const check of requirementChecks) {
    const reported = statementMetrics[check.metric];
    if (reported === undefined) continue;
    if (check.metric === 'stitchType') {
      if (!reported.some((r) => check.value.includes(r))) {
        mismatches.push({ ...check, value: check.value.join(' + '), reported: reported.join(' + ') });
      }
    } else if (Math.abs(reported - check.value) > 1e-6) {
      mismatches.push({ ...check, reported });
    }
  }
  return mismatches;
}
