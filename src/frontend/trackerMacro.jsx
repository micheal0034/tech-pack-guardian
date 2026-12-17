import React, { useEffect, useState } from 'react';
import ForgeReconciler, { Button, Heading, Inline, Lozenge, SectionMessage, Spinner, Stack, Text } from '@forge/react';
import { invoke } from '@forge/bridge';
import { ErrorNotice, GraphPeople, StyleReview, openAgent } from './components/shared';

function App() {
  const [review, setReview] = useState(null);
  const [graph, setGraph] = useState(null);
  const [rovoMsg, setRovoMsg] = useState(null);

  const load = () => {
    setReview(null);
    invoke('getStyleReview').then(setReview);
    invoke('getPageContext').then(setGraph);
  };
  useEffect(load, []);

  if (!review) return <Spinner label="Checking sample rounds against this tech pack" />;
  if (!review.ok) return <ErrorNotice error={review.error} />;
  const data = review.data;
  const latest = data.rounds[data.rounds.length - 1];

  const ask = async () => {
    const ok = await openAgent(`Which measurements keep failing across sample rounds for ${data.techpack.style}, and what should we tell the factory?`);
    if (!ok) setRovoMsg('Rovo is not enabled on this site. The tracker still works without it.');
  };

  return (
    <Stack space="space.200">
      <Inline spread="space-between" alignBlock="center" shouldWrap>
        <Inline space="space.100" alignBlock="center">
          <Heading size="small">{`Sample round tracker · ${data.techpack.style}`}</Heading>
          {latest && <Lozenge appearance={latest.verdict === 'APPROVED' ? 'success' : latest.verdict === 'REVISE' ? 'removed' : 'moved'} isBold>{`Latest: ${latest.verdictLabel}`}</Lozenge>}
        </Inline>
        <Inline space="space.100">
          <Button appearance="subtle" onClick={load}>Refresh</Button>
          <Button appearance="primary" onClick={ask}>Ask Guardian</Button>
        </Inline>
      </Inline>
      {rovoMsg && <SectionMessage appearance="information"><Text>{rovoMsg}</Text></SectionMessage>}
      {data.techpack.warnings.length > 0 && (
        <SectionMessage appearance="warning" title="Parts of this page could not be read as a tech pack">
          <Text>{data.techpack.warnings.join(' ')}</Text>
        </SectionMessage>
      )}
      <StyleReview review={data} />
      {graph?.ok && (
        <Stack space="space.100">
          <Heading size="xsmall">Who's connected (Teamwork Graph)</Heading>
          <GraphPeople graph={graph.data.graph} />
        </Stack>
      )}
    </Stack>
  );
}

ForgeReconciler.render(
  <React.StrictMode>
    <App />
  </React.StrictMode>,
);
