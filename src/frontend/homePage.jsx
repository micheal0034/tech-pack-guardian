import React, { useEffect, useState } from 'react';
import ForgeReconciler, {
  Box,
  Heading,
  Inline,
  Label,
  Link,
  List,
  ListItem,
  LoadingButton,
  SectionMessage,
  Select,
  Spinner,
  Stack,
  Text,
  Textfield,
  xcss,
} from '@forge/react';
import { invoke } from '@forge/bridge';
import { ErrorNotice, StyleReview } from './components/shared';

const card = xcss({
  borderColor: 'color.border',
  borderStyle: 'solid',
  borderWidth: 'border.width',
  borderRadius: 'border.radius.200',
  padding: 'space.300',
});

function DemoSetup({ onSeeded }) {
  const [options, setOptions] = useState(null);
  const [project, setProject] = useState(null);
  const [space, setSpace] = useState(null);
  const [busy, setBusy] = useState(false);
  const [result, setResult] = useState(null);

  useEffect(() => {
    invoke('getSetupOptions').then(setOptions);
  }, []);

  if (!options) return <Spinner label="Loading your projects and spaces" />;
  if (!options.ok) return <ErrorNotice error={options.error} />;
  const { projects, spaces, spacesError } = options.data;

  const seed = async () => {
    setBusy(true);
    const res = await invoke('seedDemo', { projectKey: project?.value, spaceId: space?.value });
    setBusy(false);
    setResult(res);
    if (res.ok) onSeeded(res.data.page.id);
  };

  return (
    <Stack space="space.200">
      <Text>
        Creates a real tech pack page (HB-2611 Harbor Utility Jacket: 12 points of measure across 5 sizes, an 8-line bill of materials, construction rules and a revision log) and two factory sample rounds in Jira with measurement reports and factory comments. Everything is created as you, in the project and space you pick.
      </Text>
      <Inline space="space.200" shouldWrap>
        <Stack space="space.050">
          <Label labelFor="project">Jira project for sample rounds</Label>
          <Select inputId="project" options={projects.map((p) => ({ label: `${p.name} (${p.key})`, value: p.key }))} value={project} onChange={setProject} placeholder="Choose a project" />
        </Stack>
        <Stack space="space.050">
          <Label labelFor="space">Confluence space for the tech pack</Label>
          <Select inputId="space" options={spaces.map((s) => ({ label: `${s.name} (${s.key})`, value: s.id }))} value={space} onChange={setSpace} placeholder="Choose a space" />
        </Stack>
      </Inline>
      {spacesError && <ErrorNotice title="Confluence is not reachable" error={`${spacesError}. Install Tech Pack Guardian on Confluence on this site too.`} />}
      <Inline>
        <LoadingButton appearance="primary" isLoading={busy} isDisabled={!project || !space} onClick={seed}>
          Create demo tech pack and sample rounds
        </LoadingButton>
      </Inline>
      {result && !result.ok && <ErrorNotice error={result.error} />}
      {result?.ok && (
        <SectionMessage appearance="success" title="Demo data created">
          <Stack space="space.100">
            <Inline space="space.100" alignBlock="center">
              <Text>Tech pack:</Text>
              {result.data.page.url ? <Link href={result.data.page.url} openNewTab>{result.data.page.title}</Link> : <Text>{result.data.page.title}</Text>}
            </Inline>
            {result.data.issues.map((i) => (
              <Inline key={i.key} space="space.100" alignBlock="center">
                <Text>{`Round ${i.round}:`}</Text>
                {i.url ? <Link href={i.url} openNewTab>{`${i.key} ${i.summary}`}</Link> : <Text>{i.key}</Text>}
              </Inline>
            ))}
            <Text>Next: open the Round 2 issue and expand the Tech Pack Guardian panel. The tech pack page already includes the Sample round tracker.</Text>
          </Stack>
        </SectionMessage>
      )}
    </Stack>
  );
}

function ReviewByPage({ initialPageId }) {
  const [value, setValue] = useState(initialPageId || '');
  const [busy, setBusy] = useState(false);
  const [res, setRes] = useState(null);
  const run = async (ref) => {
    setBusy(true);
    const r = await invoke('reviewByPage', { pageRef: ref || value });
    setBusy(false);
    setRes(r);
  };
  useEffect(() => {
    if (initialPageId) {
      setValue(initialPageId);
      // Property indexing for brand-new issues takes a moment.
      setTimeout(() => run(initialPageId), 4000);
    }
  }, [initialPageId]);
  return (
    <Stack space="space.200">
      <Label labelFor="review-url">Tech pack page URL or ID</Label>
      <Inline space="space.100" alignBlock="center">
        <Box xcss={xcss({ width: '480px' })}>
          <Textfield id="review-url" value={value} onChange={(e) => setValue(e.target.value)} placeholder="https://your-site.atlassian.net/wiki/spaces/.../pages/123456/..." />
        </Box>
        <LoadingButton appearance="primary" isLoading={busy} isDisabled={!String(value).trim()} onClick={() => run()}>
          Review style
        </LoadingButton>
      </Inline>
      {res && !res.ok && <ErrorNotice error={res.error} />}
      {res?.ok && (
        <Stack space="space.150">
          <Heading size="small">{res.data.techpack.style}</Heading>
          <StyleReview review={res.data} />
        </Stack>
      )}
    </Stack>
  );
}

function App() {
  const [seededPage, setSeededPage] = useState(null);
  return (
    <Stack space="space.400">
      <Stack space="space.100">
        <Heading size="medium">Catch factory drift before it becomes a bulk order.</Heading>
        <Text>
          Every factory sample round gets checked against the tech pack: measurements against size-by-size tolerances, material swaps against the bill of materials, and construction notes against the construction spec. Then you get the next revision request drafted for you.
        </Text>
      </Stack>
      <Box xcss={card}>
        <Stack space="space.200">
          <Heading size="medium">1. Try it with demo data</Heading>
          <DemoSetup onSeeded={setSeededPage} />
        </Stack>
      </Box>
      <Box xcss={card}>
        <Stack space="space.200">
          <Heading size="medium">2. Review a whole style</Heading>
          <Text>See every sample round linked to a tech pack, the verdict per round, and the points of measure that keep drifting.</Text>
          <ReviewByPage initialPageId={seededPage} />
        </Stack>
      </Box>
      <Box xcss={card}>
        <Stack space="space.150">
          <Heading size="medium">3. Use it on your own styles</Heading>
          <List type="ordered">
            <ListItem>Keep the tech pack in Confluence with a points-of-measure table (a POM or Code column, tolerance columns and one column per size). Bill of materials, construction and revision log tables are picked up automatically.</ListItem>
            <ListItem>Track each sample round (proto, fit, PP, TOP) as a Jira issue. Paste the factory's measurement table into the description or a comment, or have the factory comment with readings like "A1 chest width M: 61.4 cm".</ListItem>
            <ListItem>Open the issue, expand the Tech Pack Guardian panel and paste the tech pack URL once. Or ask the Tech Pack Guardian agent in Rovo chat.</ListItem>
          </List>
        </Stack>
      </Box>
    </Stack>
  );
}

ForgeReconciler.render(
  <React.StrictMode>
    <App />
  </React.StrictMode>,
);
