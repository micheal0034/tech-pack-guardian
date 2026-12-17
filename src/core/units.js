// Unit handling for garment measurements. Everything is normalised to the
// tech pack's unit (usually cm) before comparison.

const TO_CM = {
  cm: 1,
  mm: 0.1,
  in: 2.54,
};

export function normaliseUnit(raw) {
  if (!raw) return null;
  const u = String(raw).trim().toLowerCase().replace(/\.$/, '');
  if (u === 'cm' || u === 'cms' || u === 'centimeter' || u === 'centimeters' || u === 'centimetre' || u === 'centimetres') return 'cm';
  if (u === 'mm' || u === 'millimeter' || u === 'millimeters' || u === 'millimetre' || u === 'millimetres') return 'mm';
  if (u === 'in' || u === 'inch' || u === 'inches' || u === '"' || u === '”' || u === "''") return 'in';
  return null;
}

export function convert(value, fromUnit, toUnit) {
  const from = normaliseUnit(fromUnit) || toUnit;
  const to = normaliseUnit(toUnit) || 'cm';
  if (from === to) return value;
  return round((value * TO_CM[from]) / TO_CM[to], 4);
}

// Parses numbers like "54", "54.5", "54,5", "21 1/2", "1/2", "21½".
export function parseNumber(raw) {
  if (raw === null || raw === undefined) return null;
  let s = String(raw).trim();
  if (!s) return null;
  const fractions = { '½': 0.5, '¼': 0.25, '¾': 0.75, '⅛': 0.125, '⅜': 0.375, '⅝': 0.625, '⅞': 0.875 };
  let extra = 0;
  for (const [glyph, val] of Object.entries(fractions)) {
    if (s.includes(glyph)) {
      extra += val;
      s = s.replace(glyph, ' ');
    }
  }
  s = s.replace(/^[±+]/, '').trim();
  const mixed = s.match(/^(-?\d+)\s+(\d+)\/(\d+)$/);
  if (mixed) return round(Number(mixed[1]) + Number(mixed[2]) / Number(mixed[3]) + extra);
  const frac = s.match(/^(\d+)\/(\d+)$/);
  if (frac) return round(Number(frac[1]) / Number(frac[2]) + extra);
  const num = s.match(/^-?\d+(?:[.,]\d+)?/);
  if (num) return round(Number(num[0].replace(',', '.')) + extra);
  if (extra) return round(extra);
  return null;
}

export function round(n, dp = 2) {
  const f = 10 ** dp;
  return Math.round(n * f) / f;
}

export function formatNumber(n, dp = 1) {
  if (n === null || n === undefined || Number.isNaN(n)) return '—';
  const r = round(n, dp);
  return Number.isInteger(r) ? r.toFixed(dp) : String(r);
}

export function formatSigned(n, dp = 1) {
  if (n === null || n === undefined || Number.isNaN(n)) return '—';
  const r = round(n, dp);
  if (r === 0) return (0).toFixed(dp);
  return (r > 0 ? '+' : '−') + formatNumber(Math.abs(r), dp);
}
