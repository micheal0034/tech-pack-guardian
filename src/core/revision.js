// Builds the outputs that close the loop: the next-round revision request
// (Jira issue body), a findings comment, and the tech pack revision-log row.

import { bulletList, doc, heading, link, paragraph, rule, status, strong, table, text } from './adf.js';
import { VERDICT_LABEL, summarise } from './drift.js';
import { storageTables } from './techpack.js';
import { formatNumber, formatSigned } from './units.js';

export const GUARDIAN_COMMENT_PREFIX = 'Tech Pack Guardian review:';

const VERDICT_COLOR = { APPROVED: 'green', APPROVE_WITH_COMMENTS: 'yellow', REVISE: 'red', NO_DATA: 'neutral' };

const tolText = (m) => (m.tolMinus === m.tolPlus ? `±${formatNumber(m.tolPlus)}` : `−${formatNumber(m.tolMinus)} / +${formatNumber(m.tolPlus)}`);

export function styleLabel(techpack) {
  const { styleNo, styleName } = techpack.meta || {};
  return [styleNo, styleName].filter(Boolean).join(' ') || techpack.title || 'Untitled style';
}

export function buildRevisionRequest({ analysis, techpack, issue, page, round }) {
  const nextRound = (round || 1) + 1;
  const style = styleLabel(techpack);
  const unit = techpack.unit || 'cm';
  const fails = analysis.measurements.filter((m) => m.status === 'FAIL');
  const risks = analysis.measurements.filter((m) => m.status === 'AT_RISK');
  const summary = `Revision request · Round ${nextRound} · ${style}`.slice(0, 250);

  const body = [
    paragraph(
      'Review of ',
      issue.url ? link(`${issue.key} (round ${round || '?'})`, issue.url) : strong(issue.key),
      ' against ',
      page?.url ? link(page.title || 'tech pack', page.url) : strong(page?.title || 'tech pack'),
      techpack.meta?.version ? ` (${techpack.meta.version})` : '',
      `, sample size ${analysis.sampleSize}. Verdict: `,
      status(VERDICT_LABEL[analysis.verdict], VERDICT_COLOR[analysis.verdict]),
    ),
    paragraph(text(summarise(analysis), [{ type: 'em' }])),
  ];

  let section = 1;
  if (fails.length) {
    body.push(heading(3, `${section++}. Measurement corrections (${unit})`));
    body.push(
      table([
        ['POM', 'Point of measure', 'Size', 'Spec', 'Measured', 'Δ', 'Tol', 'Action'],
        ...fails.map((m) => [
          strong(m.code),
          m.name,
          m.size,
          formatNumber(m.spec),
          formatNumber(m.measured),
          formatSigned(m.delta),
          tolText(m),
          `${m.delta > 0 ? 'Reduce' : 'Increase'} by ${formatNumber(Math.abs(m.delta))}`,
        ]),
      ]),
    );
  }
  if (risks.length) {
    body.push(heading(3, `${section++}. Watch list: in tolerance but ≥80% used`));
    body.push(
      bulletList(
        risks.map((m) => `${m.code} ${m.name} (${m.size}): ${formatNumber(m.measured)} vs ${formatNumber(m.spec)} (${formatSigned(m.delta)}, ${m.toleranceUsed}% of tolerance). Aim for spec in the next round.`),
      ),
    );
  }
  if (analysis.bom.length) {
    body.push(heading(3, `${section++}. Materials (BOM)`));
    body.push(
      bulletList(
        analysis.bom.map((b) => [
          strong(`${b.component}: `),
          `spec ${b.spec}; factory reported "${b.reported}". `,
          'Not approved. Revert to spec unless the product team approves the substitute in writing on this ticket.',
        ]),
      ),
    );
  }
  if (analysis.construction.length) {
    body.push(heading(3, `${section++}. Construction`));
    body.push(
      bulletList(
        analysis.construction.map((c) => [
          strong(`${c.area} (${c.metric.toLowerCase()}): `),
          `spec ${c.spec}, factory reported ${c.reported}. Correct to spec: "${c.requirement}".`,
        ]),
      ),
    );
  }
  if (analysis.notMeasured.length) {
    body.push(heading(3, `${section++}. Missing measurements`));
    body.push(paragraph(`Please measure and report these POMs on the size ${analysis.sampleSize} sample:`));
    body.push(bulletList(analysis.notMeasured.map((n) => `${n.code} ${n.name} (spec ${formatNumber(n.spec)} ${unit})`)));
  }
  if (analysis.questions.length) {
    body.push(heading(3, `${section++}. Factory questions to answer`));
    body.push(bulletList(analysis.questions.map((q) => `"${q.text}"`)));
  }
  body.push(heading(3, `${section}. Next submission`));
  body.push(
    paragraph(
      `Please submit the round ${nextRound} sample in size ${analysis.sampleSize} with a full measurement report (all ${techpack.poms.length} POMs) and photos of any reworked areas.`,
    ),
  );
  body.push(rule());
  body.push(paragraph(text('Drafted by Tech Pack Guardian from the tech pack and factory feedback. Review before sending.', [{ type: 'em' }])));

  return { summary, adf: doc(body), nextRound, markdown: revisionMarkdown({ analysis, techpack, issue, page, round, nextRound }) };
}

export function revisionMarkdown({ analysis, techpack, issue, round, nextRound }) {
  const lines = [`**Revision request · Round ${nextRound} · ${styleLabel(techpack)}**`, `Source: ${issue.key} (round ${round || '?'}), sample size ${analysis.sampleSize}`, `Verdict: ${summarise(analysis)}`];
  const fails = analysis.measurements.filter((m) => m.status === 'FAIL');
  if (fails.length) {
    lines.push('', '| POM | Point of measure | Size | Spec | Measured | Δ | Tol | Action |', '|---|---|---|---|---|---|---|---|');
    for (const m of fails) {
      lines.push(`| ${m.code} | ${m.name} | ${m.size} | ${formatNumber(m.spec)} | ${formatNumber(m.measured)} | ${formatSigned(m.delta)} | ${tolText(m)} | ${m.delta > 0 ? 'Reduce' : 'Increase'} ${formatNumber(Math.abs(m.delta))} |`);
    }
  }
  for (const b of analysis.bom) lines.push(`- BOM ${b.component}: spec ${b.spec}, factory "${b.reported}". Revert unless approved.`);
  for (const c of analysis.construction) lines.push(`- Construction ${c.area}: spec ${c.spec}, factory ${c.reported}.`);
  for (const n of analysis.notMeasured) lines.push(`- Measure ${n.code} ${n.name} (${n.size}).`);
  for (const q of analysis.questions) lines.push(`- Answer factory question: "${q.text}"`);
  return lines.join('\n');
}

export function buildFindingsComment({ analysis, techpack, page, revisionKey }) {
  const fails = analysis.measurements.filter((m) => m.status === 'FAIL');
  const items = [
    ...fails.map((m) => `${m.code} ${m.name} (${m.size}): ${formatNumber(m.measured)} vs spec ${formatNumber(m.spec)} ${techpack.unit} (${formatSigned(m.delta)}, tol ${tolText(m)})`),
    ...analysis.bom.map((b) => `BOM: ${b.component}: spec ${b.spec}, reported "${b.reported}"`),
    ...analysis.construction.map((c) => `Construction: ${c.area} ${c.metric.toLowerCase()} ${c.reported} vs spec ${c.spec}`),
  ];
  return doc(
    paragraph(strong(GUARDIAN_COMMENT_PREFIX), ' ', status(VERDICT_LABEL[analysis.verdict], VERDICT_COLOR[analysis.verdict]), ` ${summarise(analysis)}`),
    items.length ? bulletList(items) : paragraph('All reported measurements are within tolerance and no material or construction deviations were found.'),
    paragraph(
      'Checked against ',
      page?.url ? link(page.title || 'tech pack', page.url) : (page?.title || 'the tech pack'),
      revisionKey ? `. Revision request: ${revisionKey}.` : '.',
    ),
  );
}

// ---------- Confluence revision log ----------

const esc = (s) => String(s ?? '').replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;').replace(/"/g, '&quot;');

export function revisionLogEntry({ analysis, round, issueKey, revisionKey, by, date = new Date() }) {
  return {
    rev: `R${round || '?'} review`,
    date: date.toISOString().slice(0, 10),
    change: `Sample round ${round || '?'} (${issueKey}): ${summarise(analysis)}${revisionKey ? `. Revision request ${revisionKey}` : ''}`,
    by: by || 'Tech Pack Guardian',
  };
}

// Appends a row to the revision-log table of a storage-format page, matching
// the table's column order. Adds a new "Revision log" section if none exists.
export function appendRevisionLogRow(storage, entry) {
  const tableRe = /<table\b[\s\S]*?<\/table>/gi;
  let match;
  while ((match = tableRe.exec(storage))) {
    const [t] = storageTables(match[0]);
    if (!t || !t.rows.length) continue;
    const header = t.rows[0].map((h) => h.toLowerCase());
    const isRev = header.some((h) => /^rev/.test(h)) && header.some((h) => /change|description|summary/.test(h));
    if (!isRev) continue;
    const cells = header.map((h) => {
      if (/^rev/.test(h)) return entry.rev;
      if (/date/.test(h)) return entry.date;
      if (/change|description|summary/.test(h)) return entry.change;
      if (/^by$|author|owner/.test(h)) return entry.by;
      return '';
    });
    const row = `<tr>${cells.map((c) => `<td><p>${esc(c)}</p></td>`).join('')}</tr>`;
    const tableHtml = match[0];
    const closeIdx = tableHtml.lastIndexOf('</tbody>') !== -1 ? tableHtml.lastIndexOf('</tbody>') : tableHtml.lastIndexOf('</table>');
    const updated = tableHtml.slice(0, closeIdx) + row + tableHtml.slice(closeIdx);
    return { storage: storage.slice(0, match.index) + updated + storage.slice(match.index + tableHtml.length), created: false };
  }
  const section =
    '<h2>Revision log</h2><table><tbody>' +
    '<tr><th><p>Rev</p></th><th><p>Date</p></th><th><p>Change</p></th><th><p>By</p></th></tr>' +
    `<tr><td><p>${esc(entry.rev)}</p></td><td><p>${esc(entry.date)}</p></td><td><p>${esc(entry.change)}</p></td><td><p>${esc(entry.by)}</p></td></tr>` +
    '</tbody></table>';
  return { storage: `${storage}${section}`, created: true };
}
