import { beforeEach, describe, expect, it, vi } from 'vitest';

vi.mock('@forge/api', () => import('./helpers/forgeApiMock.js'));

const { createGuardian } = await import('../src/services/guardian.js');
const { graphContext, QUERIES } = await import('../src/services/graph.js');
const { parseTechPack } = await import('../src/core/techpack.js');
const { createFakeSite } = await import('./helpers/fakeSite.js');
const { TECH_PACK_TITLE, sampleRounds, techPackStorage } = await import('../src/seed/demoData.js');

let site;
let guardian;

beforeEach(() => {
  site = createFakeSite();
  guardian = createGuardian(site.client);
});

async function seeded() {
  const res = await guardian.seedDemo({ projectKey: 'SMP', spaceId: '98304' });
  return res;
}

describe('seedDemo', () => {
  it('creates a real tech pack page, two linked sample rounds and factory comments', async () => {
    const res = await seeded();
    expect(res.page.title).toBe(TECH_PACK_TITLE);
    expect(res.page.url).toBe(`https://acme.atlassian.net/wiki/spaces/PD/pages/${res.page.id}`);
    expect(res.issues.map((i) => i.key)).toEqual(['SMP-1', 'SMP-2']);
    const r2 = site.state.issues.get('SMP-2');
    expect(r2.properties.techpackGuardian).toEqual({ pageId: res.page.id, role: 'sample', round: 2, styleNo: 'HB-2611' });
    expect(r2.comments).toHaveLength(4);
    expect(r2.remoteLinks[0].object.url).toBe(res.page.url);
    expect(r2.fields.issuetype).toBeDefined();
    expect(site.state.links).toHaveLength(1);
    const created = site.state.calls.find((c) => c.route === '/rest/api/3/issue' && c.method === 'POST');
    expect(created.body.fields.issuetype.id).toBe('10002'); // prefers Task
  });
  it('never overwrites an existing page with the same title', async () => {
    site.addPage({ title: TECH_PACK_TITLE, storage: '<p>someone else</p>' });
    const res = await seeded();
    expect(res.page.title).toBe(`${TECH_PACK_TITLE} (demo 2)`);
  });
  it('validates its inputs', async () => {
    await expect(guardian.seedDemo({ projectKey: 'smp; drop', spaceId: '1' })).rejects.toThrow(/Choose a Jira project/);
    await expect(guardian.seedDemo({ projectKey: 'SMP', spaceId: 'abc' })).rejects.toThrow(/Choose a Confluence space/);
  });
});

describe('analyzeIssue', () => {
  it('analyzes the seeded round 2 end to end', async () => {
    await seeded();
    const res = await guardian.analyzeIssue('smp-2');
    expect(res.linked).toBe(true);
    expect(res.linkedVia).toBe('linked in Tech Pack Guardian');
    expect(res.round).toBe(2);
    expect(res.issue.url).toBe('https://acme.atlassian.net/browse/SMP-2');
    expect(res.analysis.counts).toMatchObject({ fail: 3, atRisk: 2, bom: 1, construction: 2, notMeasured: 1 });
    expect(res.provenance.sourcesRead).toBe(5);
  });
  it('falls back to a Confluence link in the description', async () => {
    const pageId = site.addPage({ title: 'TP', storage: techPackStorage() });
    const round = sampleRounds(`https://acme.atlassian.net/wiki/spaces/PD/pages/${pageId}/TP`)[1];
    const key = site.addIssue({ summary: round.summary, description: round.description, comments: round.comments });
    const res = await guardian.analyzeIssue(key);
    expect(res.linkedVia).toBe('Confluence link in the description');
    expect(res.analysis.verdict).toBe('REVISE');
  });
  it('asks for a link when none can be found', async () => {
    const key = site.addIssue({ summary: 'Fit sample', description: null });
    const res = await guardian.analyzeIssue(key);
    expect(res.linked).toBe(false);
    expect(res.message).toMatch(/No tech pack is linked/);
  });
  it('rejects malformed issue keys before calling Jira', async () => {
    await expect(guardian.analyzeIssue('../../admin')).rejects.toThrow(/not a valid Jira issue key/);
    expect(site.state.calls).toHaveLength(0);
  });
});

describe('linkTechPack', () => {
  it('links an issue to a page given its URL and stores the round', async () => {
    const pageId = site.addPage({ title: 'TP', storage: techPackStorage() });
    const key = site.addIssue({ summary: 'HB-2611 PP sample Round 3', description: null });
    const res = await guardian.linkTechPack(key, `https://acme.atlassian.net/wiki/spaces/PD/pages/${pageId}/TP`);
    expect(res.page.id).toBe(pageId);
    expect(site.state.issues.get(key).properties.techpackGuardian).toMatchObject({ pageId, round: 3, role: 'sample' });
  });
  it('refuses pages that are not tech packs', async () => {
    const pageId = site.addPage({ title: 'Notes', storage: '<p>hello</p>' });
    const key = site.addIssue({ summary: 'x', description: null });
    await expect(guardian.linkTechPack(key, pageId)).rejects.toThrow(/no points-of-measure table/);
  });
});

describe('createRevisionRequest', () => {
  it('creates, links and comments, then refuses to duplicate', async () => {
    const { page } = await seeded();
    const res = await guardian.createRevisionRequest('SMP-2');
    expect(res).toMatchObject({ alreadyExists: false, revisionKey: 'SMP-3', nextRound: 3, commentPosted: true, linkedToSource: true });
    const rev = site.state.issues.get('SMP-3');
    expect(rev.fields.summary).toBe('Revision request · Round 3 · HB-2611 Harbor Utility Jacket');
    expect(rev.properties.techpackGuardian).toMatchObject({ role: 'revision', round: 3, sourceKey: 'SMP-2', pageId: page.id });
    expect(site.state.issues.get('SMP-2').properties.techpackGuardian.revisionKey).toBe('SMP-3');
    expect(site.state.issues.get('SMP-2').comments).toHaveLength(5);

    const again = await guardian.createRevisionRequest('SMP-2');
    expect(again).toMatchObject({ alreadyExists: true, revisionKey: 'SMP-3' });
    expect(site.state.issues.size).toBe(3);
  });
  it('does not create a request for an approved sample', async () => {
    const pageId = site.addPage({ title: 'TP', storage: techPackStorage() });
    const tp = parseTechPack(techPackStorage());
    const rows = [['POM', 'Measured (cm)'], ...tp.poms.map((p) => [p.code, String(p.specs.M)])];
    const { doc, table } = await import('../src/core/adf.js');
    const key = site.addIssue({ summary: 'Round 4', description: doc(table(rows)), properties: { techpackGuardian: { pageId, round: 4 } } });
    await expect(guardian.createRevisionRequest(key)).rejects.toThrow(/nothing to revise/);
  });
});

describe('logOnTechPack and reviewStyle', () => {
  it('appends to the Confluence revision log with a version bump', async () => {
    const { page } = await seeded();
    const res = await guardian.logOnTechPack('SMP-2', { by: 'Tester' });
    expect(res.newVersion).toBe(2);
    const updated = parseTechPack(site.state.pages.get(page.id).storage);
    expect(updated.revisions.at(-1)).toMatchObject({ rev: 'R2 review', by: 'Tester' });
  });
  it('reviews every round of a style and separates revision requests', async () => {
    const { page } = await seeded();
    await guardian.createRevisionRequest('SMP-2');
    const review = await guardian.reviewStyle(page.id);
    expect(review.rounds.map((r) => [r.key, r.round, r.verdict])).toEqual([
      ['SMP-1', 1, 'REVISE'],
      ['SMP-2', 2, 'REVISE'],
    ]);
    expect(review.revisions).toEqual([expect.objectContaining({ key: 'SMP-3', round: 3 })]);
    expect(review.recurring[0]).toMatchObject({ code: 'C2', failures: 2 });
  });
});

describe('Teamwork Graph context', () => {
  it('maps curated query results and uses prefixed operation names', async () => {
    site.state.graphResponses = {
      confluencePageOwners: { edges: [{ node: { __typename: 'AtlassianUser', accountId: 'u1', name: 'Dana Product' } }] },
      jiraWorkItemHierarchy: { edges: [{ node: { __typename: 'JiraWorkItem', id: 'w1', key: 'SMP-1', summary: 'Proto', webUrl: 'https://x', status: { name: 'Done' } } }] },
    };
    const g = await graphContext(site.client, { cloudId: 'cloud-1', pageId: '400000', spaceId: '98304', issueId: '10002' });
    expect(g.owners).toEqual([{ __typename: 'AtlassianUser', accountId: 'u1', name: 'Dana Product' }]);
    expect(g.linkedWorkItems[0].key).toBe('SMP-1');
    expect(g.available).toBe(true);
    expect(g.notes.length).toBe(2); // contributors + teams unavailable in this fake
    const ops = site.state.graphCalls.map((c) => c.operationName);
    expect(ops.every((o) => /^techpackguardian_[a-zA-Z]{4,}$/.test(o))).toBe(true);
    const ownerCall = site.state.graphCalls.find((c) => c.operationName === 'techpackguardian_pageOwners');
    expect(ownerCall.variables).toEqual({ id: 'ari:cloud:confluence:cloud-1:page/400000' });
  });
  it('degrades gracefully without a cloud ID', async () => {
    const g = await graphContext(site.client, { pageId: '1' });
    expect(g.notes[0]).toMatch(/No cloudId/);
    expect(site.state.graphCalls).toHaveLength(0);
  });
  it('only uses curated queries, never raw Cypher', () => {
    for (const q of Object.values(QUERIES)) expect(q).not.toMatch(/cypherQuery|MATCH \(/);
  });
});

describe('self-comment safety', () => {
  it("never reads its own findings comment back as factory data", async () => {
    await seeded();
    const before = await guardian.analyzeIssue('SMP-2');
    await guardian.postFindings('SMP-2');
    await guardian.postFindings('SMP-2');
    const after = await guardian.analyzeIssue('SMP-2');
    expect(after.analysis.counts).toEqual(before.analysis.counts);
    expect(after.analysis.measurements).toEqual(before.analysis.measurements);
  });
});

describe('Sample round tracker embed', () => {
  const ids = { appId: '2c9850be-a273-4e11-bbb5-bb7cfd99441d', environmentId: '55271ea0-0ef1-495b-9a04-533aa7389c5a', environmentType: 'development' };
  it('seeds the tech pack with the tracker macro without breaking parsing', async () => {
    const res = await guardian.seedDemo({ projectKey: 'SMP', spaceId: '98304', trackerMacro: ids });
    const storage = site.state.pages.get(res.page.id).storage;
    expect(storage).toContain(`<ac:adf-attribute key="extension-key">${ids.appId}/${ids.environmentId}/static/sample-round-tracker</ac:adf-attribute>`);
    expect(storage).toContain('<ac:adf-parameter key="forge-environment">DEVELOPMENT</ac:adf-parameter>');
    const tp = parseTechPack(storage);
    expect(tp.poms).toHaveLength(12);
    expect(tp.warnings).toEqual([]);
  });
  it('adds the tracker to an existing page once', async () => {
    const pageId = site.addPage({ title: 'TP', storage: techPackStorage() });
    expect(await guardian.addTrackerToPage(pageId, ids)).toMatchObject({ alreadyPresent: false, newVersion: 2 });
    expect(await guardian.addTrackerToPage(pageId, ids)).toMatchObject({ alreadyPresent: true });
  });
  it('omits the macro when IDs are missing or malformed', async () => {
    const res = await guardian.seedDemo({ projectKey: 'SMP', spaceId: '98304', trackerMacro: { appId: '<script>', environmentId: 'x' } });
    expect(site.state.pages.get(res.page.id).storage).not.toContain('adf-extension');
    await expect(guardian.addTrackerToPage(res.page.id, null)).rejects.toThrow();
  });
});
