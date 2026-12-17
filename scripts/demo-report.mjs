// Runs the drift engine over the bundled demo data, entirely offline.
// Usage: npm run demo
import { analyze, summarise } from '../src/core/drift.js';
import { extractFactoryReport } from '../src/core/factoryReport.js';
import { buildRevisionRequest } from '../src/core/revision.js';
import { parseTechPack } from '../src/core/techpack.js';
import { TECH_PACK_TITLE, sampleRounds, techPackStorage } from '../src/seed/demoData.js';

const techpack = parseTechPack(techPackStorage(), { title: TECH_PACK_TITLE });
console.log(`Tech pack: ${TECH_PACK_TITLE}`);
console.log(`  ${techpack.poms.length} POMs · sizes ${techpack.sizes.join('/')} · ${techpack.bom.length} BOM lines · ${techpack.construction.length} construction rules · unit ${techpack.unit}`);
if (techpack.warnings.length) console.log('  warnings:', techpack.warnings);

for (const round of sampleRounds('https://example.atlassian.net/wiki/spaces/PD/pages/123456/Tech+Pack')) {
  const sources = [
    { id: 'description', kind: 'description', adf: round.description },
    ...round.comments.map((adf, i) => ({ id: `c${i + 1}`, kind: 'comment', adf })),
  ];
  const report = extractFactoryReport(sources, techpack);
  const analysis = analyze(techpack, report);
  console.log(`\nRound ${round.round}: ${round.summary}`);
  console.log(`  ${summarise(analysis)} (score ${analysis.score}%)`);
  for (const m of analysis.measurements.filter((x) => x.status !== 'PASS')) {
    console.log(`  ${m.status.padEnd(8)} ${m.code} ${m.name} ${m.size}: ${m.measured} vs ${m.spec} (Δ ${m.delta}, ${m.toleranceUsed}% tol) [${m.source.via}]`);
  }
  for (const b of analysis.bom) console.log(`  BOM      ${b.component}: "${b.reported}" vs ${b.spec}`);
  for (const c of analysis.construction) console.log(`  CONSTR   ${c.area} ${c.metric}: ${c.reported} vs ${c.spec}`);
  for (const n of analysis.notMeasured) console.log(`  MISSING  ${n.code} ${n.name} ${n.size}`);
  for (const q of analysis.questions) console.log(`  QUESTION ${q.text}`);
  if (round.round === 2) {
    const rr = buildRevisionRequest({ analysis, techpack, issue: { key: 'SMP-2' }, page: { title: TECH_PACK_TITLE }, round: 2 });
    console.log(`\n${rr.markdown}`);
  }
}
