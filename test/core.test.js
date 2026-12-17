import { describe, expect, it } from 'vitest';
import { adfTables, adfToText, adfUrls, doc, paragraph, table, text } from '../src/core/adf.js';
import { compareConstruction, mentionsArea, parseConstructionRequirement, readStatementMetrics } from '../src/core/construction.js';
import { analyze, evaluateMeasurement, summarise } from '../src/core/drift.js';
import { detectRound, detectSampleSize, extractFactoryReport, splitStatements } from '../src/core/factoryReport.js';
import { confluencePageAri, extractPageId, jiraIssueAri, pageIdFromUrls, recurringIssues } from '../src/core/linking.js';
import { appendRevisionLogRow, buildFindingsComment, buildRevisionRequest, revisionLogEntry } from '../src/core/revision.js';
import { cleanSizeLabel, isSizeLabel, parseTechPack } from '../src/core/techpack.js';
import { convert, formatSigned, normaliseUnit, parseNumber } from '../src/core/units.js';
import { TECH_PACK_TITLE, sampleRounds, techPackStorage } from '../src/seed/demoData.js';

const techpack = parseTechPack(techPackStorage(), { title: TECH_PACK_TITLE });

function runRound(n) {
  const round = sampleRounds('https://acme.atlassian.net/wiki/spaces/PD/pages/400000/x')[n - 1];
  const sources = [
    { id: 'description', kind: 'description', adf: round.description },
    ...round.comments.map((adf, i) => ({ id: `c${i}`, kind: 'comment', author: 'Factory QC', adf })),
  ];
  const report = extractFactoryReport(sources, techpack);
  return { report, analysis: analyze(techpack, report) };
}

describe('units', () => {
  it('parses decimals, commas and fractions', () => {
    expect(parseNumber('54.5')).toBe(54.5);
    expect(parseNumber('54,5')).toBe(54.5);
    expect(parseNumber('21 1/2')).toBe(21.5);
    expect(parseNumber('21½')).toBe(21.5);
    expect(parseNumber('±1.0')).toBe(1);
    expect(parseNumber('n/a')).toBeNull();
  });
  it('converts between cm, mm and inches', () => {
    expect(convert(1, 'in', 'cm')).toBeCloseTo(2.54);
    expect(convert(15, 'mm', 'cm')).toBeCloseTo(1.5);
    expect(normaliseUnit('"')).toBe('in');
  });
  it('formats signed deltas with a real minus sign', () => {
    expect(formatSigned(-0.8)).toBe('−0.8');
    expect(formatSigned(1.4)).toBe('+1.4');
  });
});

describe('tech pack parser', () => {
  it('reads every section of the demo tech pack', () => {
    expect(techpack.poms).toHaveLength(12);
    expect(techpack.sizes).toEqual(['XS', 'S', 'M', 'L', 'XL']);
    expect(techpack.bom).toHaveLength(8);
    expect(techpack.construction).toHaveLength(7);
    expect(techpack.revisions).toHaveLength(3);
    expect(techpack.unit).toBe('cm');
    expect(techpack.meta).toMatchObject({ styleNo: 'HB-2611', styleName: 'Harbor Utility Jacket', baseSize: 'M', version: 'v3' });
    expect(techpack.warnings).toEqual([]);
  });
  it('keeps asymmetric tolerances', () => {
    const sleeve = techpack.poms.find((p) => p.code === 'C2');
    expect(sleeve).toMatchObject({ tolMinus: 0.5, tolPlus: 1, specs: { M: 86 } });
  });
  it('handles a single ± tolerance column, extra columns and inch units', () => {
    const storage = `<h2>Spec</h2><table><tbody>
      <tr><th>Code</th><th>Description</th><th>Tolerance ±</th><th>Notes</th><th>S (in)</th><th>M (in)</th></tr>
      <tr><td>1</td><td>Chest</td><td>1/2</td><td>x</td><td>20</td><td>21 1/2</td></tr>
    </tbody></table>`;
    const tp = parseTechPack(storage);
    expect(tp.unit).toBe('in');
    expect(tp.poms[0]).toMatchObject({ code: '1', name: 'Chest', tolMinus: 0.5, tolPlus: 0.5, specs: { S: 20, M: 21.5 } });
    expect(tp.warnings.length).toBe(2); // no BOM, no construction
  });
  it('warns when a page is not a tech pack', () => {
    expect(parseTechPack('<p>Meeting notes</p>').warnings[0]).toMatch(/points-of-measure/);
  });
  it('recognises size labels', () => {
    expect(isSizeLabel('M (cm)')).toBe(true);
    expect(isSizeLabel('34')).toBe(true);
    expect(isSizeLabel('Notes')).toBe(false);
    expect(cleanSizeLabel('Size xl')).toBe('XL');
  });
});

describe('construction vocabulary', () => {
  it('turns requirements into checks', () => {
    const checks = parseConstructionRequirement('Single needle lockstitch, 12 SPI, 1 cm seam allowance, fully seam taped');
    expect(checks.find((c) => c.metric === 'spi').value).toBe(12);
    expect(checks.find((c) => c.metric === 'seamAllowance').value).toBe(10);
    expect(checks.find((c) => c.metric === 'dimension')).toBeUndefined();
    expect(checks.find((c) => c.metric === 'stitchType').value).toEqual(['single needle']);
  });
  it('ignores what the factory says it did NOT do', () => {
    const m = readStatementMetrics('Hem finished with single needle instead of coverstitch to save time.');
    expect(m.stitchType).toEqual(['single needle']);
  });
  it('matches areas by meaningful words, singular or plural', () => {
    expect(mentionsArea('Side seams were sewn at 10 SPI', 'Side seams')).toBe(true);
    expect(mentionsArea('Inside label is fine', 'Side seams')).toBe(false);
    expect(mentionsArea('pocket corner bartacks done', 'Pocket corners')).toBe(true);
  });
  it('reports only real mismatches', () => {
    const checks = parseConstructionRequirement('Double needle coverstitch, 3 cm turn-back');
    expect(compareConstruction(checks, readStatementMetrics('Hem in double needle coverstitch, 30 mm turn-back'))).toEqual([]);
    expect(compareConstruction(checks, readStatementMetrics('Hem in single needle'))).toHaveLength(1);
  });
});

describe('factory report extraction', () => {
  it('reads wide tables, inline comment readings and keeps the latest reading', () => {
    const { report } = runRound(2);
    expect(report.sampleSize).toBe('M');
    const chestM = report.measurements.find((m) => m.code === 'A1' && m.size === 'M');
    expect(chestM).toMatchObject({ value: 61.4, via: 'text' });
    expect(report.history.filter((h) => h.code === 'A1' && h.size === 'M')).toHaveLength(2);
    expect(report.measurements.filter((m) => m.size === 'S')).toHaveLength(11);
  });
  it('reads long tables', () => {
    const { report } = runRound(1);
    expect(report.measurements).toHaveLength(12);
    expect(report.measurements.every((m) => m.size === 'M')).toBe(true);
  });
  it('converts inline readings given in other units', () => {
    const adf = doc(paragraph('C4 cuff opening M measured 131 mm.'));
    const report = extractFactoryReport([{ id: 'd', kind: 'description', adf }], techpack);
    expect(report.measurements[0]).toMatchObject({ code: 'C4', size: 'M', value: 13.1 });
  });
  it('does not mistake unrelated numbers for measurements', () => {
    const adf = doc(paragraph('A1 looks fine, shipped 2 cartons on 12 Dec.'));
    const report = extractFactoryReport([{ id: 'd', kind: 'description', adf }], techpack);
    expect(report.measurements).toHaveLength(0);
  });
  it('detects sample size and round', () => {
    expect(detectSampleSize('Sample size: L', techpack)).toBe('L');
    expect(detectSampleSize('nothing here', techpack)).toBe('M');
    expect(detectRound('Fit sample · Round 2')).toBe(2);
    expect(detectRound('PP sample R3')).toBe(3);
    expect(detectRound('no round', 1)).toBe(1);
  });
  it('splits statements and strips speaker labels', () => {
    expect(splitStatements('Lumen QC: Shipped today. Can we keep it? Please confirm.')).toEqual(['Shipped today.', 'Can we keep it? Please confirm.']);
  });
});

describe('drift engine', () => {
  it('classifies tolerance boundaries', () => {
    const pom = { code: 'X', name: 'X', tolMinus: 0.5, tolPlus: 1, specs: { M: 10 } };
    expect(evaluateMeasurement(pom, 'M', 11).status).toBe('AT_RISK'); // exactly at +tol: still in tolerance
    expect(evaluateMeasurement(pom, 'M', 11.1).status).toBe('FAIL');
    expect(evaluateMeasurement(pom, 'M', 9.6).status).toBe('AT_RISK');
    expect(evaluateMeasurement(pom, 'M', 9.4).status).toBe('FAIL');
    expect(evaluateMeasurement(pom, 'M', 10.3).status).toBe('PASS');
    expect(evaluateMeasurement(pom, 'XL', 10)).toBeNull();
  });
  it('finds every planted problem in round 2 and nothing else', () => {
    const { analysis } = runRound(2);
    expect(analysis.verdict).toBe('REVISE');
    expect(analysis.measurements.filter((m) => m.status === 'FAIL').map((m) => `${m.code}-${m.size}`)).toEqual(['A1-M', 'C1-M', 'C2-M']);
    expect(analysis.measurements.filter((m) => m.status === 'AT_RISK').map((m) => `${m.code}-${m.size}`).sort()).toEqual(['A1-L', 'B1-M']);
    expect(analysis.notMeasured.map((n) => n.code)).toEqual(['E1']);
    expect(analysis.bom).toHaveLength(1);
    expect(analysis.bom[0]).toMatchObject({ component: 'Center front zipper', reported: 'a generic #5 coil zipper from a local supplier' });
    expect(analysis.construction.map((c) => `${c.area}:${c.reported}`)).toEqual(['Side seams:10 SPI', 'Hem:single needle']);
    expect(analysis.questions).toHaveLength(1);
    expect(analysis.corrections[0]).toMatch(/^Reduce A1 Chest width \(M\) by 1\.4 cm/);
    expect(summarise(analysis)).toContain('3 of 33 measurements out of tolerance');
  });
  it('flags the stock fabric substitute in round 1', () => {
    const { analysis } = runRound(1);
    expect(analysis.bom[0].component).toBe('Shell fabric');
    expect(analysis.bom[0].reported).toMatch(/stock substitute/);
    expect(analysis.measurements.filter((m) => m.status === 'FAIL').map((m) => m.code)).toEqual(['C2']);
  });
  it('approves a clean sample', () => {
    const rows = [['POM', 'Measured (cm)'], ...techpack.poms.map((p) => [p.code, String(p.specs.M)])];
    const report = extractFactoryReport([{ id: 'd', kind: 'description', adf: doc(table(rows)) }], techpack);
    const analysis = analyze(techpack, report);
    expect(analysis.verdict).toBe('APPROVED');
    expect(analysis.score).toBe(100);
  });
  it('reports NO_DATA when the factory has not sent anything', () => {
    const report = extractFactoryReport([{ id: 'd', kind: 'description', adf: doc(paragraph('Sample in production.')) }], techpack);
    expect(analyze(techpack, report).verdict).toBe('NO_DATA');
  });
});

describe('revision outputs', () => {
  const { analysis } = runRound(2);
  const issue = { key: 'SMP-2', url: 'https://acme.atlassian.net/browse/SMP-2' };
  const page = { title: TECH_PACK_TITLE, url: 'https://acme.atlassian.net/wiki/x' };

  it('builds a valid ADF revision request for the next round', () => {
    const rr = buildRevisionRequest({ analysis, techpack, issue, page, round: 2 });
    expect(rr.nextRound).toBe(3);
    expect(rr.summary).toBe('Revision request · Round 3 · HB-2611 Harbor Utility Jacket');
    expect(rr.adf.type).toBe('doc');
    const tables = adfTables(rr.adf);
    expect(tables[0][0]).toEqual(['POM', 'Point of measure', 'Size', 'Spec', 'Measured', 'Δ', 'Tol', 'Action']);
    expect(tables[0].slice(1).map((r) => r[0])).toEqual(['A1', 'C1', 'C2']);
    const body = adfToText(rr.adf);
    expect(body).toContain('Center front zipper');
    expect(body).toContain('E1 Chest pocket width');
    expect(rr.markdown).toContain('| C2 | Sleeve length from CB | M | 86.0 | 85.2 | −0.8 | −0.5 / +1.0 | Increase 0.8 |');
  });
  it('every ADF text node is a non-empty string', () => {
    const rr = buildRevisionRequest({ analysis, techpack, issue, page, round: 2 });
    const walk = (n) => {
      if (Array.isArray(n)) return n.forEach(walk);
      if (n?.type === 'text') expect(n.text.length).toBeGreaterThan(0);
      if (n?.content) walk(n.content);
    };
    walk(rr.adf);
    walk(buildFindingsComment({ analysis, techpack, page, revisionKey: 'SMP-3' }));
  });
  it('appends a row to the existing revision log in column order', () => {
    const entry = revisionLogEntry({ analysis, round: 2, issueKey: 'SMP-2', revisionKey: 'SMP-3', by: 'Tester', date: new Date('2026-12-18T10:00:00Z') });
    const { storage, created } = appendRevisionLogRow(techPackStorage(), entry);
    expect(created).toBe(false);
    const updated = parseTechPack(storage);
    expect(updated.revisions).toHaveLength(4);
    expect(updated.revisions[3]).toMatchObject({ rev: 'R2 review', date: '2026-12-18', by: 'Tester' });
    expect(updated.revisions[3].change).toContain('Revision request SMP-3');
    expect(updated.poms).toHaveLength(12); // rest of the page untouched
  });
  it('adds a revision log section when the page has none, escaping HTML', () => {
    const { storage, created } = appendRevisionLogRow('<p>x</p>', { rev: 'R1', date: '2026-12-01', change: '<b>bad</b> & co', by: 'me' });
    expect(created).toBe(true);
    expect(storage).toContain('&lt;b&gt;bad&lt;/b&gt; &amp; co');
  });
});

describe('linking', () => {
  it('extracts page IDs from common Confluence URL shapes', () => {
    expect(extractPageId('https://a.atlassian.net/wiki/spaces/PD/pages/123456/Tech+Pack')).toBe('123456');
    expect(extractPageId('https://a.atlassian.net/wiki/pages/viewpage.action?pageId=777')).toBe('777');
    expect(extractPageId('https://a.atlassian.net/wiki/spaces/PD/pages/edit-v2/98765')).toBe('98765');
    expect(extractPageId('4242')).toBe('4242');
    expect(extractPageId('not a page')).toBeNull();
    expect(pageIdFromUrls(['https://example.com/pages/1', 'https://a.atlassian.net/wiki/spaces/X/pages/555/y'])).toBe('555');
  });
  it('builds ARIs for the Teamwork Graph', () => {
    expect(jiraIssueAri('c1', '10001')).toBe('ari:cloud:jira:c1:issue/10001');
    expect(confluencePageAri('c1', '42')).toBe('ari:cloud:confluence:c1:page/42');
  });
  it('finds points of measure that fail in more than one round', () => {
    const r1 = runRound(1).analysis;
    const r2 = runRound(2).analysis;
    const rec = recurringIssues([{ round: 1, key: 'SMP-1', analysis: r1 }, { round: 2, key: 'SMP-2', analysis: r2 }]);
    expect(rec[0]).toMatchObject({ code: 'C2', failures: 2 });
    expect(rec.map((s) => s.code)).toContain('A1');
  });
  it('collects URLs from ADF links and text', () => {
    const adf = doc(paragraph(text('spec', [{ type: 'link', attrs: { href: 'https://a/wiki/spaces/X/pages/1' } }]), ' see https://b.example/x'));
    expect(adfUrls(adf)).toEqual(['https://a/wiki/spaces/X/pages/1', 'https://b.example/x']);
  });
});
