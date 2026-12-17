import { readFileSync, existsSync } from 'node:fs';
import { beforeEach, describe, expect, it, vi } from 'vitest';
import { parse as parseYaml } from 'yaml';

vi.mock('@forge/api', () => import('./helpers/forgeApiMock.js'));

const holder = { site: null };
vi.mock('../src/services/client.js', async () => {
  const actual = await vi.importActual('../src/services/client.js');
  return { ...actual, createClient: () => holder.site.client };
});

const actions = await import('../src/actions/index.js');
const index = await import('../src/index.js');
const { createFakeSite } = await import('./helpers/fakeSite.js');
const { createGuardian } = await import('../src/services/guardian.js');

beforeEach(async () => {
  holder.site = createFakeSite();
  await createGuardian(holder.site.client).seedDemo({ projectKey: 'SMP', spaceId: '98304' });
});

describe('Rovo actions', () => {
  it('analyze-sample-round uses the issue from Rovo context when no input is given', async () => {
    const res = await actions.analyzeSampleRound({ context: { cloudId: 'c', jira: { issueKey: 'SMP-2' } } });
    expect(res.ok).toBe(true);
    expect(res.verdict).toBe('Revise & resubmit');
    expect(res.outOfTolerance.map((m) => m.pom)).toEqual(['A1', 'C1', 'C2']);
    expect(res.outOfTolerance[2]).toMatchObject({ spec: 86, measured: 85.2, delta: '−0.8', tolerance: '-0.5/+1.0' });
    expect(res.bomDeviations[0].quote).toContain('instead of VZ-5WR-2W');
    expect(JSON.stringify(res).length).toBeLessThan(20000);
  });
  it('returns a helpful error instead of throwing on bad input', async () => {
    const res = await actions.analyzeSampleRound({ issueKey: 'DROP TABLE' });
    expect(res.ok).toBe(false);
    expect(res.error).toMatch(/not a valid Jira issue key/);
    expect(res.hint).toBeDefined();
    expect((await actions.analyzeSampleRound({})).ok).toBe(false);
  });
  it('get-tech-pack resolves the tech pack from a sample round', async () => {
    const res = await actions.getTechPack({ issueKey: 'SMP-1' });
    expect(res.ok).toBe(true);
    expect(res.pointsOfMeasure).toHaveLength(12);
    expect(res.billOfMaterials[2].code).toBe('VZ-5WR-2W');
  });
  it('get-tech-pack uses the Confluence page in context', async () => {
    const pageId = [...holder.site.state.pages.keys()][0];
    const res = await actions.getTechPack({ context: { confluence: { contentId: pageId } } });
    expect(res.page.id).toBe(pageId);
  });
  it('draft-revision-request creates nothing', async () => {
    const before = holder.site.state.issues.size;
    const res = await actions.draftRevisionRequest({ issueKey: 'SMP-2' });
    expect(res.ok).toBe(true);
    expect(res.draftMarkdown).toContain('Revision request · Round 3');
    expect(holder.site.state.issues.size).toBe(before);
  });
  it('create-revision-request is idempotent and honours postComment=false', async () => {
    const first = await actions.createRevisionRequest({ issueKey: 'SMP-2', postComment: false });
    expect(first).toMatchObject({ ok: true, revisionKey: 'SMP-3', commentPosted: false });
    const second = await actions.createRevisionRequest({ issueKey: 'SMP-2' });
    expect(second).toMatchObject({ ok: true, alreadyExists: true, revisionKey: 'SMP-3' });
  });
  it('review-style-history reports recurring problems', async () => {
    const res = await actions.reviewStyleHistory({ issueKey: 'SMP-2' });
    expect(res.recurringProblems[0]).toMatchObject({ pom: 'C2', failures: 2 });
    expect(res.recurringProblems[0].byRound).toEqual(['R1: −1.0 (FAIL)', 'R2: −0.8 (FAIL)']);
  });
  it('find-related-context returns graph data with notes when lookups fail', async () => {
    const res = await actions.findRelatedContext({ context: { cloudId: 'c', jira: { issueKey: 'SMP-2' } } });
    expect(res.ok).toBe(true);
    expect(res.techPack.title).toContain('HB-2611');
    expect(Array.isArray(res.notes)).toBe(true);
  });
  it('log-review-on-tech-pack and link-tech-pack work', async () => {
    expect((await actions.logReviewOnTechPack({ issueKey: 'SMP-2' })).newVersion).toBe(2);
    expect((await actions.linkTechPack({ issueKey: 'SMP-1' })).ok).toBe(false);
  });
});

describe('manifest wiring', () => {
  const manifest = parseYaml(readFileSync(new URL('../manifest.yml', import.meta.url), 'utf8'));
  const m = manifest.modules;
  const fnKeys = new Set(m.function.map((f) => f.key));
  const actionKeys = new Set(m.action.map((a) => a.key));

  it('every function handler is exported from src/index.js', () => {
    for (const f of m.function) {
      const [, exportName] = f.handler.split('.');
      expect(typeof index[exportName], f.handler).toBe('function');
    }
  });
  it('every action points at a declared function and has a description', () => {
    for (const a of m.action) {
      expect(fnKeys.has(a.function), a.key).toBe(true);
      expect(a.description.length).toBeGreaterThan(40);
      expect(['GET', 'CREATE', 'UPDATE', 'DELETE', 'TRIGGER']).toContain(a.actionVerb);
    }
  });
  it('agent, skill and MCP reference real actions', () => {
    const agent = m['rovo:agent'][0];
    expect(agent.name.length).toBeLessThanOrEqual(30);
    for (const k of agent.actions) expect(actionKeys.has(k), k).toBe(true);
    for (const k of m['rovo:mcp'][0].tools) expect(actionKeys.has(k), k).toBe(true);
    const skill = m['rovo:skill'][0];
    for (const k of skill.dependencies.tools) expect(actionKeys.has(k), k).toBe(true);
    const skillMd = readFileSync(new URL(`../${skill.source.dir}/SKILL.md`, import.meta.url), 'utf8');
    const allowed = skillMd.match(/allowed-tools:\s*(.+)/)[1].split(/\s+/);
    for (const k of skill.dependencies.tools) expect(allowed).toContain(k);
    expect(skillMd).toMatch(/name: spec-drift-review/);
  });
  it('rovo metadata respects documented limits', () => {
    const { rovo } = manifest.app;
    expect(rovo.tag.length).toBeLessThanOrEqual(8);
    expect(rovo.description.length).toBeLessThanOrEqual(100);
    expect(rovo.keywords.join('').length).toBeLessThanOrEqual(50);
  });
  it('resources exist on disk and the app makes no external calls', () => {
    for (const r of manifest.resources) expect(existsSync(new URL(`../${r.path}`, import.meta.url)), r.path).toBe(true);
    expect(manifest.permissions.external).toBeUndefined();
  });
});
