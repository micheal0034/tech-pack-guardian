import React, { useEffect, useState } from 'react';
import ForgeReconciler, {
  BarChart,
  Box,
  Button,
  DynamicTable,
  EmptyState,
  Heading,
  Inline,
  Link,
  List,
  ListItem,
  LoadingButton,
  Lozenge,
  ProgressBar,
  SectionMessage,
  Spinner,
  Stack,
  Tab,
  TabList,
  TabPanel,
  Tabs,
  Text,
  Textfield,
  Toggle,
  Label,
  xcss,
} from '@forge/react';

const panelPad = xcss({ paddingBlock: 'space.150' });
import { invoke } from '@forge/bridge';
import {
  ErrorNotice,
  GraphPeople,
  STATUS_APPEARANCE,
  STATUS_LABEL,
  StatTile,
  VERDICT_APPEARANCE,
  fmt,
  openAgent,
  signed,
  tolText,
} from './components/shared';

function LinkForm({ message, onLinked }) {
  const [value, setValue] = useState('');
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState(null);
  const submit = async () => {
    setBusy(true);
    setError(null);
    const res = await invoke('linkTechPack', { pageRef: value });
    setBusy(false);
    if (res.ok) onLinked();
    else setError(res.error);
  };
  return (
    <Stack space="space.150">
      <EmptyState
        header="Link this sample round to its tech pack"
        description={message || 'Paste the Confluence URL of the tech pack. Tech Pack Guardian will check every factory measurement, material and construction note on this issue against it.'}
        width="narrow"
      />
      <Label labelFor="techpack-url">Tech pack page URL or ID</Label>
      <Textfield id="techpack-url" placeholder="https://your-site.atlassian.net/wiki/spaces/.../pages/123456/..." value={value} onChange={(e) => setValue(e.target.value)} />
      <Inline space="space.100">
        <LoadingButton appearance="primary" isLoading={busy} isDisabled={!value.trim()} onClick={submit}>
          Link tech pack
        </LoadingButton>
      </Inline>
      {error && <ErrorNotice error={error} title="Could not link that page" />}
    </Stack>
  );
}

function MeasurementsTab({ analysis }) {
  const [onlyIssues, setOnlyIssues] = useState(true);
  const list = onlyIssues ? analysis.measurements.filter((m) => m.status !== 'PASS') : analysis.measurements;
  const rows = list.map((m) => ({
    key: `${m.code}-${m.size}`,
    cells: [
      { key: 'pom', content: <Text weight="bold">{m.code}</Text> },
      { key: 'name', content: <Text>{m.name}</Text> },
      { key: 'size', content: <Text>{m.size}</Text> },
      { key: 'spec', content: <Text>{fmt(m.spec)}</Text> },
      { key: 'measured', content: <Text weight="medium">{fmt(m.measured)}</Text> },
      { key: 'delta', content: <Text>{signed(m.delta)}</Text> },
      { key: 'tol', content: <Text>{tolText(m)}</Text> },
      { key: 'status', content: <Lozenge appearance={STATUS_APPEARANCE[m.status]}>{`${STATUS_LABEL[m.status]} · ${m.toleranceUsed}%`}</Lozenge> },
      { key: 'src', content: <Text size="small">{m.source?.kind === 'comment' ? 'comment' : 'report'}</Text> },
    ],
  }));
  const chart = analysis.measurements
    .filter((m) => m.size === analysis.sampleSize)
    .map((m) => ({ pom: m.code, used: Math.min(m.toleranceUsed, 250), status: STATUS_LABEL[m.status] }));
  return (
    <Stack space="space.200">
      <Inline space="space.100" alignBlock="center">
        <Toggle id="only-issues" isChecked={onlyIssues} onChange={() => setOnlyIssues(!onlyIssues)} />
        <Label labelFor="only-issues">{`Only show problems (${analysis.counts.fail + analysis.counts.atRisk} of ${analysis.counts.checked})`}</Label>
      </Inline>
      <DynamicTable
        head={{
          cells: [
            { key: 'pom', content: 'POM' },
            { key: 'name', content: 'Point of measure' },
            { key: 'size', content: 'Size' },
            { key: 'spec', content: `Spec (${analysis.unit})` },
            { key: 'measured', content: 'Measured' },
            { key: 'delta', content: 'Δ' },
            { key: 'tol', content: 'Tolerance' },
            { key: 'status', content: 'Status · tol. used' },
            { key: 'src', content: 'From' },
          ],
        }}
        rows={rows}
        emptyView="Every reported measurement is comfortably within tolerance."
      />
      {analysis.notMeasured.length > 0 && (
        <SectionMessage appearance="warning" title={`Not measured on the size ${analysis.sampleSize} sample`}>
          <Text>{analysis.notMeasured.map((n) => `${n.code} ${n.name}`).join(', ')}</Text>
        </SectionMessage>
      )}
      {chart.length > 0 && (
        <BarChart data={chart} xAccessor="pom" yAccessor="used" colorAccessor="status" title={`Tolerance used per point of measure, size ${analysis.sampleSize} (%)`} subtitle="Above 100% means out of tolerance" height={240} />
      )}
    </Stack>
  );
}

function Finding({ title, spec, reported, quote, source }) {
  return (
    <SectionMessage appearance="warning" title={title}>
      <Stack space="space.050">
        <Text>{`Spec: ${spec}`}</Text>
        <Text>{`Factory: ${reported}`}</Text>
        {quote && <Text size="small">{`“${quote}”${source?.author ? ` (${source.author})` : ''}`}</Text>}
      </Stack>
    </SectionMessage>
  );
}

function MaterialsTab({ analysis }) {
  const none = !analysis.bom.length && !analysis.construction.length && !analysis.questions.length;
  return (
    <Stack space="space.150">
      {none && <SectionMessage appearance="success" title="No material or construction changes reported"><Text>The factory notes don't mention any substitutions or construction changes against the tech pack.</Text></SectionMessage>}
      {analysis.bom.map((b, i) => (
        <Finding key={`bom-${i}`} title={`Material swap: ${b.component}`} spec={b.spec} reported={b.reported} quote={b.quote} source={b.source} />
      ))}
      {analysis.construction.map((c, i) => (
        <Finding key={`con-${i}`} title={`Construction: ${c.area} (${c.metric.toLowerCase()})`} spec={`${c.spec} (“${c.requirement}”)`} reported={c.reported} quote={c.quote} source={c.source} />
      ))}
      {analysis.questions.length > 0 && (
        <SectionMessage appearance="information" title="Factory questions waiting for an answer">
          <List type="unordered">
            {analysis.questions.map((q, i) => <ListItem key={`q-${i}`}>{q.text}</ListItem>)}
          </List>
        </SectionMessage>
      )}
    </Stack>
  );
}

function NextRoundTab({ data, onChanged }) {
  const [busy, setBusy] = useState(null);
  const [result, setResult] = useState(null);
  const [error, setError] = useState(null);
  const [draft, setDraft] = useState(null);
  const { analysis } = data;
  const canRevise = analysis.verdict === 'REVISE' || analysis.verdict === 'APPROVE_WITH_COMMENTS';

  useEffect(() => {
    invoke('draftRevision').then((res) => res.ok && setDraft(res.data));
  }, [data.revisionKey]);

  const run = async (name, fn, payload) => {
    setBusy(name);
    setError(null);
    const res = await invoke(fn, payload);
    setBusy(null);
    if (res.ok) {
      setResult({ name, data: res.data });
      if (name === 'create') onChanged();
    } else setError(res.error);
  };

  return (
    <Stack space="space.200">
      {data.revisionKey && (
        <SectionMessage appearance="success" title={`Revision request ${data.revisionKey} is open for round ${data.round + 1}`}>
          <Text>Tech Pack Guardian won't create a duplicate. Open the request to edit or send it to the factory.</Text>
        </SectionMessage>
      )}
      {draft && (
        <Stack space="space.100">
          <Heading size="small">{draft.summary}</Heading>
          {analysis.corrections.length > 0 && (
            <List type="ordered">
              {analysis.corrections.map((c, i) => <ListItem key={`c-${i}`}>{c}</ListItem>)}
            </List>
          )}
          <List type="unordered">
            {analysis.bom.map((b, i) => <ListItem key={`b-${i}`}>{`Revert ${b.component} to ${b.spec}`}</ListItem>)}
            {analysis.construction.map((c, i) => <ListItem key={`k-${i}`}>{`${c.area}: restore ${c.spec}`}</ListItem>)}
            {analysis.notMeasured.map((n, i) => <ListItem key={`n-${i}`}>{`Measure ${n.code} ${n.name}`}</ListItem>)}
          </List>
        </Stack>
      )}
      <Inline space="space.100" shouldWrap>
        <LoadingButton appearance="primary" isLoading={busy === 'create'} isDisabled={!canRevise || Boolean(data.revisionKey)} onClick={() => run('create', 'createRevisionRequest', { postComment: true })}>
          Create revision request
        </LoadingButton>
        <LoadingButton isLoading={busy === 'comment'} onClick={() => run('comment', 'postFindings')}>
          Post findings as comment
        </LoadingButton>
        <LoadingButton isLoading={busy === 'log'} onClick={() => run('log', 'logOnTechPack')}>
          Log review on tech pack
        </LoadingButton>
      </Inline>
      {!canRevise && <Text size="small">Nothing to revise: this round is within spec.</Text>}
      {result?.name === 'create' && (
        <SectionMessage appearance="success" title={result.data.alreadyExists ? 'Revision request already exists' : `Created ${result.data.revisionKey}`}>
          <Stack space="space.050">
            {result.data.revisionUrl && <Link href={result.data.revisionUrl} openNewTab>{`Open ${result.data.revisionKey}`}</Link>}
            {!result.data.alreadyExists && <Text>{`Linked to this sample round and the tech pack${result.data.commentPosted ? ', findings posted as a comment' : ''}.`}</Text>}
          </Stack>
        </SectionMessage>
      )}
      {result?.name === 'comment' && <SectionMessage appearance="success" title="Findings posted as a comment"><Text>Refresh the issue to see it in the activity feed.</Text></SectionMessage>}
      {result?.name === 'log' && (
        <SectionMessage appearance="success" title={`Logged on ${result.data.pageTitle} (version ${result.data.newVersion})`}>
          <Stack space="space.050">
            <Text>{result.data.entry.change}</Text>
            {result.data.pageUrl && <Link href={result.data.pageUrl} openNewTab>Open the tech pack</Link>}
          </Stack>
        </SectionMessage>
      )}
      {error && <ErrorNotice error={error} />}
    </Stack>
  );
}

function ConnectionsTab() {
  const [state, setState] = useState({ loading: true });
  useEffect(() => {
    invoke('getRelatedContext').then((res) => setState({ loading: false, res }));
  }, []);
  if (state.loading) return <Spinner label="Asking the Teamwork Graph" />;
  if (!state.res.ok) return <ErrorNotice error={state.res.error} />;
  return (
    <Stack space="space.150">
      <Text>People and work connected to this sample round and its tech pack, from the Atlassian Teamwork Graph.</Text>
      <GraphPeople graph={state.res.data.graph} />
    </Stack>
  );
}

function App() {
  const [state, setState] = useState({ loading: true });
  const [rovoMsg, setRovoMsg] = useState(null);
  const load = async () => {
    setState((s) => ({ ...s, loading: true }));
    const res = await invoke('getIssueAnalysis');
    setState({ loading: false, res });
  };
  useEffect(() => {
    load();
  }, []);

  if (state.loading && !state.res) return <Spinner label="Checking this sample against the tech pack" />;
  const { res } = state;
  if (!res.ok) return <ErrorNotice error={res.error} />;
  const data = res.data;
  if (!data.linked) return <LinkForm message={data.message} onLinked={load} />;
  const a = data.analysis;
  const c = a.counts;

  const ask = async () => {
    const ok = await openAgent(`Review sample round ${data.issue.key} against the tech pack and tell me what to send back to the factory.`);
    if (!ok) setRovoMsg('Rovo is not enabled on this site. Every check in this panel still works without it.');
  };

  return (
    <Stack space="space.200">
      <Inline spread="space-between" alignBlock="center" shouldWrap>
        <Inline space="space.100" alignBlock="center" shouldWrap>
          <Lozenge appearance={VERDICT_APPEARANCE[a.verdict]} isBold>{data.verdictLabel}</Lozenge>
          <Text>{`Round ${data.round} · size ${a.sampleSize} · checked against`}</Text>
          {data.page.url ? <Link href={data.page.url} openNewTab>{data.page.title}</Link> : <Text>{data.page.title}</Text>}
          {data.techpack.meta?.version && <Lozenge>{data.techpack.meta.version}</Lozenge>}
        </Inline>
        <Inline space="space.100">
          <Button appearance="subtle" onClick={load}>Re-check</Button>
          <Button appearance="primary" onClick={ask}>Ask Guardian</Button>
        </Inline>
      </Inline>
      {rovoMsg && <SectionMessage appearance="information"><Text>{rovoMsg}</Text></SectionMessage>}
      <Inline space="space.100" shouldWrap>
        <StatTile value={a.score === null ? '—' : `${a.score}%`} label="in tolerance" />
        <StatTile value={c.fail} label="out of tolerance" appearance={c.fail ? 'removed' : 'success'} />
        <StatTile value={c.atRisk} label="at risk" appearance={c.atRisk ? 'moved' : 'success'} />
        <StatTile value={c.bom} label="material swaps" appearance={c.bom ? 'removed' : 'success'} />
        <StatTile value={c.construction} label="construction" appearance={c.construction ? 'removed' : 'success'} />
        <StatTile value={c.notMeasured} label="not measured" appearance={c.notMeasured ? 'moved' : 'success'} />
      </Inline>
      {a.score !== null && <ProgressBar value={a.score / 100} appearance={a.verdict === 'APPROVED' ? 'success' : 'default'} ariaLabel="Share of measurements in tolerance" />}
      {data.techpack.warnings.length > 0 && (
        <SectionMessage appearance="warning" title="Parts of the tech pack could not be read">
          <Text>{data.techpack.warnings.join(' ')}</Text>
        </SectionMessage>
      )}
      <Tabs id="guardian-tabs">
        <TabList>
          <Tab>{`Measurements (${c.checked})`}</Tab>
          <Tab>{`Materials & construction (${c.bom + c.construction})`}</Tab>
          <Tab>Next round</Tab>
          <Tab>Connections</Tab>
        </TabList>
        <TabPanel>
          <Box xcss={panelPad}><MeasurementsTab analysis={a} /></Box>
        </TabPanel>
        <TabPanel>
          <Box xcss={panelPad}><MaterialsTab analysis={a} /></Box>
        </TabPanel>
        <TabPanel>
          <Box xcss={panelPad}><NextRoundTab data={data} onChanged={load} /></Box>
        </TabPanel>
        <TabPanel>
          <Box xcss={panelPad}><ConnectionsTab /></Box>
        </TabPanel>
      </Tabs>
      <Text size="small">{`Read the description and ${data.provenance.sourcesRead - 1} comment(s) on ${data.issue.key} · tech pack found via ${data.linkedVia} · ${data.techpack.pomCount} POMs, ${data.techpack.bomCount} BOM lines, ${data.techpack.constructionCount} construction rules`}</Text>
    </Stack>
  );
}

ForgeReconciler.render(
  <React.StrictMode>
    <App />
  </React.StrictMode>,
);
