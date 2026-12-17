// The drift engine: compares a parsed tech pack with a factory report and
// produces deterministic, explainable findings. The Rovo agent narrates these
// findings; it never invents the numbers.

import { compareConstruction, mentionsArea, readStatementMetrics, significantTokens } from './construction.js';
import { formatNumber, formatSigned, round } from './units.js';

export const AT_RISK_RATIO = 0.8; // >= 80% of tolerance consumed

const SUBSTITUTION = /\b(instead of|in place of|rather than|substitut\w*|replac\w*|swap\w*|switch\w*|changed to|alternative|not available|unavailable|out of stock|lead time|deviat\w*|could not source|couldn't source|used .* not)\b/i;
const QUESTION = /\?|\bplease (advise|confirm)\b|\bkindly (advise|confirm)\b|\bneed (your )?(approval|confirmation)\b/i;

export function evaluateMeasurement(pom, size, measured) {
  const spec = pom.specs[size];
  if (spec === undefined) return null;
  const delta = round(measured - spec, 2);
  const tol = delta < 0 ? pom.tolMinus : pom.tolPlus;
  const ratio = tol > 0 ? Math.abs(delta) / tol : delta === 0 ? 0 : Infinity;
  let statusValue = 'PASS';
  if (ratio > 1 + 1e-9) statusValue = 'FAIL';
  else if (ratio >= AT_RISK_RATIO) statusValue = 'AT_RISK';
  return {
    code: pom.code,
    name: pom.name,
    size,
    spec,
    measured: round(measured, 2),
    delta,
    tolMinus: pom.tolMinus,
    tolPlus: pom.tolPlus,
    toleranceUsed: Number.isFinite(ratio) ? Math.round(ratio * 100) : 999,
    status: statusValue,
  };
}

function componentMentioned(statement, item) {
  if (item.code && item.code.length >= 3 && statement.toLowerCase().includes(item.code.toLowerCase())) return true;
  if (item.component && mentionsArea(statement, item.component)) return true;
  return false;
}

function extractReported(statement) {
  const m = statement.match(
    /\b(?:used|using|use|replaced (?:it )?with|switched to|changed to|substituted (?:it )?with|swapped (?:it )?for|went with|fitted)\s+(.+?)(?=\s+(?:instead of|in place of|rather than|due to|because|as the|since)\b|[.;,]|$)/i,
  );
  if (m) return m[1].trim();
  const sub = statement.match(/\b(?:is|was|are|were)\s+(?:a|an|the)\s+(.+?\bsubstitute\b.*?)(?=\s+(?:because|due to|since|as)\b|[.;,]|$)/i);
  return sub ? sub[1].trim() : null;
}

function bomFindings(techpack, report) {
  const findings = [];
  const seen = new Set();
  // 1) Explicit "materials used" tables.
  for (const row of report.materials) {
    const item = techpack.bom.find((b) => mentionsArea(row.component, b.component) || mentionsArea(b.component, row.component));
    if (!item) continue;
    const specText = [item.material, item.code, item.color].filter(Boolean).join(' ').toLowerCase();
    const usedTokens = significantTokens(row.used);
    const matches = usedTokens.filter((t) => specText.includes(t)).length;
    if (usedTokens.length && matches / usedTokens.length < 0.6) {
      const key = `${item.component}|${row.used}`;
      if (seen.has(key)) continue;
      seen.add(key);
      findings.push({
        type: 'BOM',
        severity: 'DEVIATION',
        component: item.component,
        spec: [item.material, item.code, item.color].filter(Boolean).join(' · '),
        reported: row.used,
        quote: `${row.component}: ${row.used}`,
        source: { id: row.sourceId, kind: row.kind, author: row.author, created: row.created },
      });
    }
  }
  // 2) Substitutions stated in prose.
  for (const st of report.statements) {
    if (!SUBSTITUTION.test(st.text)) continue;
    for (const item of techpack.bom) {
      if (!componentMentioned(st.text, item)) continue;
      const key = `${item.component}|${st.text}`;
      if (seen.has(key)) continue;
      seen.add(key);
      findings.push({
        type: 'BOM',
        severity: 'DEVIATION',
        component: item.component,
        spec: [item.material, item.code, item.color].filter(Boolean).join(' · '),
        reported: extractReported(st.text) || 'See factory note',
        quote: st.text,
        source: { id: st.sourceId, kind: st.kind, author: st.author, created: st.created },
      });
    }
  }
  return findings;
}

function constructionFindings(techpack, report) {
  const findings = [];
  for (const req of techpack.construction) {
    if (!req.checks.length) continue;
    for (const st of report.statements) {
      if (!mentionsArea(st.text, req.area)) continue;
      const metrics = readStatementMetrics(st.text);
      for (const mm of compareConstruction(req.checks, metrics)) {
        const specValue = mm.metric === 'stitchType' ? mm.value : `${formatNumber(mm.value, mm.metric === 'spi' ? 0 : 1)} ${mm.unit}`;
        const reportedValue = mm.metric === 'stitchType' ? mm.reported : `${formatNumber(mm.reported, mm.metric === 'spi' ? 0 : 1)} ${mm.unit}`;
        findings.push({
          type: 'CONSTRUCTION',
          severity: 'DEVIATION',
          area: req.area,
          metric: mm.label,
          spec: specValue,
          reported: reportedValue,
          requirement: req.requirement,
          quote: st.text,
          source: { id: st.sourceId, kind: st.kind, author: st.author, created: st.created },
        });
      }
    }
  }
  return findings;
}

export function correctionText(m, unit = 'cm') {
  const direction = m.delta > 0 ? 'Reduce' : 'Increase';
  return `${direction} ${m.code} ${m.name} (${m.size}) by ${formatNumber(Math.abs(m.delta))} ${unit} — measured ${formatNumber(m.measured)} vs spec ${formatNumber(m.spec)} (tol −${formatNumber(m.tolMinus)}/+${formatNumber(m.tolPlus)})`;
}

export function analyze(techpack, report) {
  const byCode = new Map(techpack.poms.map((p) => [p.code, p]));
  const measurements = [];
  for (const r of report.measurements) {
    const pom = byCode.get(r.code);
    if (!pom) continue;
    const ev = evaluateMeasurement(pom, r.size, r.value);
    if (ev) measurements.push({ ...ev, source: { id: r.sourceId, kind: r.kind, via: r.via, author: r.author, created: r.created } });
  }
  measurements.sort((a, b) => techpack.poms.findIndex((p) => p.code === a.code) - techpack.poms.findIndex((p) => p.code === b.code));

  const measuredAtSample = new Set(measurements.filter((m) => m.size === report.sampleSize).map((m) => m.code));
  const notMeasured = techpack.poms
    .filter((p) => p.specs[report.sampleSize] !== undefined && !measuredAtSample.has(p.code))
    .map((p) => ({ code: p.code, name: p.name, size: report.sampleSize, spec: p.specs[report.sampleSize] }));

  const bom = bomFindings(techpack, report);
  const construction = constructionFindings(techpack, report);
  const questions = report.statements
    .filter((s) => QUESTION.test(s.text))
    .map((s) => ({ text: s.text, source: { id: s.sourceId, kind: s.kind, author: s.author, created: s.created } }));

  const fail = measurements.filter((m) => m.status === 'FAIL');
  const atRisk = measurements.filter((m) => m.status === 'AT_RISK');
  const pass = measurements.filter((m) => m.status === 'PASS');

  let verdict = 'APPROVED';
  if (fail.length || bom.length || construction.length) verdict = 'REVISE';
  else if (atRisk.length || notMeasured.length || questions.length) verdict = 'APPROVE_WITH_COMMENTS';
  if (!measurements.length && !bom.length && !construction.length) verdict = 'NO_DATA';

  const checked = measurements.length;
  return {
    sampleSize: report.sampleSize,
    unit: techpack.unit,
    verdict,
    score: checked ? Math.round((pass.length / checked) * 100) : null,
    counts: {
      checked,
      pass: pass.length,
      atRisk: atRisk.length,
      fail: fail.length,
      notMeasured: notMeasured.length,
      bom: bom.length,
      construction: construction.length,
      questions: questions.length,
    },
    measurements,
    notMeasured,
    bom,
    construction,
    questions,
    corrections: fail.map((m) => correctionText(m, techpack.unit)),
  };
}

export const VERDICT_LABEL = {
  APPROVED: 'Approved',
  APPROVE_WITH_COMMENTS: 'Approve with comments',
  REVISE: 'Revise & resubmit',
  NO_DATA: 'No factory data yet',
};

export function summarise(analysis) {
  const c = analysis.counts;
  const parts = [`${VERDICT_LABEL[analysis.verdict]}`];
  if (c.checked) parts.push(`${c.fail} of ${c.checked} measurements out of tolerance`);
  if (c.atRisk) parts.push(`${c.atRisk} at risk`);
  if (c.bom) parts.push(`${c.bom} BOM deviation${c.bom === 1 ? '' : 's'}`);
  if (c.construction) parts.push(`${c.construction} construction deviation${c.construction === 1 ? '' : 's'}`);
  if (c.notMeasured) parts.push(`${c.notMeasured} POM${c.notMeasured === 1 ? '' : 's'} not measured`);
  return parts.join(' · ');
}

export { formatSigned };
