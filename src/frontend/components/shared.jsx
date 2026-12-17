import React from 'react';
import { Box, DynamicTable, Heading, Inline, LineChart, Link, Lozenge, SectionMessage, Stack, Text, xcss } from '@forge/react';
import { rovo } from '@forge/bridge';

export const AGENT = { type: 'forge', agentKey: 'tech-pack-guardian', agentName: 'Tech Pack Guardian' };

export const VERDICT_APPEARANCE = {
  APPROVED: 'success',
  APPROVE_WITH_COMMENTS: 'moved',
  REVISE: 'removed',
  NO_DATA: 'default',
};

export const STATUS_APPEARANCE = { PASS: 'success', AT_RISK: 'moved', FAIL: 'removed' };
export const STATUS_LABEL = { PASS: 'In tolerance', AT_RISK: 'At risk', FAIL: 'Out of tolerance' };

export const fmt = (n, dp = 1) => (n === null || n === undefined ? '—' : Number(n).toFixed(dp));
export const signed = (n, dp = 1) => {
  if (n === null || n === undefined) return '—';
  const r = Number(n);
  if (Math.abs(r) < 0.0001) return (0).toFixed(dp);
  return `${r > 0 ? '+' : '−'}${Math.abs(r).toFixed(dp)}`;
};
export const tolText = (m) => (m.tolMinus === m.tolPlus ? `±${fmt(m.tolPlus)}` : `−${fmt(m.tolMinus)} / +${fmt(m.tolPlus)}`);

const tileStyle = xcss({
  backgroundColor: 'color.background.neutral',
  borderRadius: 'border.radius.200',
  paddingBlock: 'space.100',
  paddingInline: 'space.150',
  minWidth: '96px',
});

export function StatTile({ value, label, appearance }) {
  return (
    <Box xcss={tileStyle}>
      <Stack space="space.050">
        <Heading size="medium">{String(value)}</Heading>
        <Inline space="space.050" alignBlock="center">
          {appearance ? <Lozenge appearance={appearance}>{label}</Lozenge> : <Text size="small">{label}</Text>}
        </Inline>
      </Stack>
    </Box>
  );
}

export function ErrorNotice({ error, title = 'Tech Pack Guardian could not finish' }) {
  return (
    <SectionMessage appearance="error" title={title}>
      <Text>{error}</Text>
    </SectionMessage>
  );
}

export async function openAgent(prompt) {
  try {
    if (await rovo.isEnabled()) {
      await rovo.open({ ...AGENT, prompt });
      return true;
    }
  } catch (e) {
    // fall through
  }
  return false;
}

export function StyleReview({ review }) {
  if (!review) return null;
  const rows = review.rounds.map((r) => ({
    key: r.key,
    cells: [
      { key: 'round', content: <Text weight="bold">{`R${r.round}`}</Text> },
      { key: 'issue', content: r.url ? <Link href={r.url} openNewTab>{r.key}</Link> : <Text>{r.key}</Text> },
      { key: 'summary', content: <Text>{r.summary}</Text> },
      { key: 'verdict', content: <Lozenge appearance={VERDICT_APPEARANCE[r.verdict]} isBold>{r.verdictLabel}</Lozenge> },
      { key: 'fail', content: <Text>{`${r.counts.fail} / ${r.counts.checked}`}</Text> },
      { key: 'bom', content: <Text>{String(r.counts.bom + r.counts.construction)}</Text> },
      { key: 'score', content: <Text>{r.score === null ? '—' : `${r.score}%`}</Text> },
    ],
  }));
  const chartData = [];
  for (const s of review.recurring.slice(0, 5)) {
    for (const p of s.points) chartData.push({ round: `R${p.round}`, delta: p.delta, pom: `${s.code} ${s.name}` });
  }
  return (
    <Stack space="space.200">
      <DynamicTable
        caption="Sample rounds checked against this tech pack"
        head={{
          cells: [
            { key: 'round', content: 'Round' },
            { key: 'issue', content: 'Issue' },
            { key: 'summary', content: 'Sample' },
            { key: 'verdict', content: 'Verdict' },
            { key: 'fail', content: 'Out of tol.' },
            { key: 'bom', content: 'Material / construction' },
            { key: 'score', content: 'In tol.' },
          ],
        }}
        rows={rows}
        emptyView="No sample rounds are linked to this tech pack yet. Open a Jira sample issue and link it from the Tech Pack Guardian panel."
      />
      {review.revisions.length > 0 && (
        <Inline space="space.100" alignBlock="center" shouldWrap>
          <Text weight="medium">Revision requests:</Text>
          {review.revisions.map((r) => (
            <Lozenge key={r.key} appearance="inprogress">{`${r.key} · R${r.round} · ${r.status}`}</Lozenge>
          ))}
        </Inline>
      )}
      {review.recurring.length > 0 && (
        <Stack space="space.100">
          <Heading size="small">Points of measure that drift</Heading>
          {review.rounds.length > 1 && chartData.length > 0 && (
            <LineChart data={chartData} xAccessor="round" yAccessor="delta" colorAccessor="pom" title="Deviation from spec by round (cm)" subtitle={`Sample size ${review.techpack.meta?.baseSize || ''}`} height={260} />
          )}
          {review.recurring.map((s) => (
            <Inline key={s.code} space="space.100" alignBlock="center" shouldWrap>
              <Text weight="bold">{`${s.code} ${s.name}`}</Text>
              {s.failures > 1 && <Lozenge appearance="removed" isBold>{`failed ${s.failures} rounds`}</Lozenge>}
              {s.points.map((p) => (
                <Lozenge key={`${s.code}-${p.round}`} appearance={STATUS_APPEARANCE[p.status]}>{`R${p.round} ${signed(p.delta)}`}</Lozenge>
              ))}
            </Inline>
          ))}
        </Stack>
      )}
    </Stack>
  );
}

export function GraphPeople({ graph }) {
  if (!graph) return null;
  const empty = !graph.owners.length && !graph.contributors.length && !graph.teams.length && !graph.linkedWorkItems.length;
  return (
    <Stack space="space.150">
      {graph.owners.length > 0 && (
        <Inline space="space.100" alignBlock="center" shouldWrap>
          <Text weight="medium">Spec owner:</Text>
          {graph.owners.map((u) => <Lozenge key={u.accountId} appearance="new">{u.name}</Lozenge>)}
        </Inline>
      )}
      {graph.contributors.length > 0 && (
        <Inline space="space.100" alignBlock="center" shouldWrap>
          <Text weight="medium">Contributors:</Text>
          {graph.contributors.map((u) => <Lozenge key={u.accountId}>{u.name}</Lozenge>)}
        </Inline>
      )}
      {graph.teams.length > 0 && (
        <Inline space="space.100" alignBlock="center" shouldWrap>
          <Text weight="medium">Teams on this space:</Text>
          {graph.teams.map((t) => <Lozenge key={t.id} appearance="discovery">{t.displayName}</Lozenge>)}
        </Inline>
      )}
      {graph.linkedWorkItems.length > 0 && (
        <Stack space="space.050">
          <Text weight="medium">Linked work items:</Text>
          {graph.linkedWorkItems.map((w) => (
            <Inline key={w.id} space="space.100" alignBlock="center">
              {w.webUrl ? <Link href={w.webUrl} openNewTab>{w.key}</Link> : <Text>{w.key}</Text>}
              <Text>{w.summary}</Text>
              {w.status?.name && <Lozenge>{w.status.name}</Lozenge>}
            </Inline>
          ))}
        </Stack>
      )}
      {empty && <Text>The Teamwork Graph returned no related people or work for you here yet. Results only include what you have permission to see, and new content can take a few minutes to appear.</Text>}
      {graph.notes.length > 0 && <Text size="small" color="color.text.subtlest">{`Some graph lookups were unavailable: ${graph.notes.join(' | ')}`}</Text>}
    </Stack>
  );
}
