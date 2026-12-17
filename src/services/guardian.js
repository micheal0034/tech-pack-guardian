// Orchestration used by both the UI resolvers and the Rovo actions, so the
// panel, the Confluence macro and the agent always agree on the numbers.

import { adfToText, adfUrls } from '../core/adf.js';
import { VERDICT_LABEL, analyze, summarise } from '../core/drift.js';
import { detectRound, extractFactoryReport } from '../core/factoryReport.js';
import { extractPageId, pageIdFromUrls, recurringIssues } from '../core/linking.js';
import { GUARDIAN_COMMENT_PREFIX, appendRevisionLogRow, buildFindingsComment, buildRevisionRequest, revisionLogEntry, styleLabel } from '../core/revision.js';
import { parseTechPack } from '../core/techpack.js';
import { STYLE, TECH_PACK_TITLE, sampleRounds, techPackStorage, trackerMacroStorage } from '../seed/demoData.js';
import { GuardianError } from './client.js';
import { assertPageId, createPage, findPageByTitle, getPage, updatePageStorage } from './confluence.js';
import { graphContext } from './graph.js';
import {
  addComment,
  addRemoteLink,
  assertIssueKey,
  createIssue,
  getBaseUrl,
  getComments,
  getIssue,
  getRemoteLinkUrls,
  linkIssues,
  pickIssueType,
  searchIssues,
  setIssueProperty,
} from './jira.js';

export function createGuardian(client) {
  let baseUrlPromise = null;
  const baseUrl = () => {
    baseUrlPromise = baseUrlPromise || getBaseUrl(client).catch(() => '');
    return baseUrlPromise;
  };

  async function loadTechPack(pageRef) {
    const pageId = assertPageId(extractPageId(pageRef) || pageRef);
    const page = await getPage(client, pageId, await baseUrl());
    const techpack = parseTechPack(page.storage, { title: page.title });
    return { page, techpack };
  }

  async function findTechPackForIssue(issue) {
    if (issue.property?.pageId) return { pageId: String(issue.property.pageId), via: 'linked in Tech Pack Guardian' };
    const fromDescription = pageIdFromUrls(adfUrls(issue.description));
    if (fromDescription) return { pageId: fromDescription, via: 'Confluence link in the description' };
    try {
      const fromRemote = pageIdFromUrls(await getRemoteLinkUrls(client, issue.key));
      if (fromRemote) return { pageId: fromRemote, via: 'Confluence remote link' };
    } catch {
      // Remote links are optional.
    }
    return null;
  }

  async function loadIssue(issueKey) {
    const key = assertIssueKey(issueKey);
    const issue = await getIssue(client, key, await baseUrl());
    return issue;
  }

  function roundOf(issue) {
    return Number(issue.property?.round) || detectRound(issue.summary, 1);
  }

  async function analyzeLoaded(issue, techpackBundle) {
    // Skip our own findings comments: they quote spec values and must never
    // be read back as factory data.
    const comments = (await getComments(client, issue.key)).filter((c) => !isGuardianComment(c.adf));
    const sources = [
      { id: 'description', kind: 'description', author: issue.reporter, created: issue.created, adf: issue.description },
      ...comments.map((c) => ({ id: c.id, kind: 'comment', author: c.author, created: c.created, adf: c.adf })),
    ];
    const report = extractFactoryReport(sources, techpackBundle.techpack);
    const analysis = analyze(techpackBundle.techpack, report);
    return { analysis, sourcesRead: sources.length, statementsRead: report.statements.length };
  }

  async function analyzeIssue(issueKey) {
    const issue = await loadIssue(issueKey);
    const link = await findTechPackForIssue(issue);
    if (!link) {
      return { issue: publicIssue(issue), linked: false, message: `No tech pack is linked to ${issue.key}. Link one by pasting the Confluence page URL.` };
    }
    const bundle = await loadTechPack(link.pageId);
    const { analysis, sourcesRead, statementsRead } = await analyzeLoaded(issue, bundle);
    return {
      linked: true,
      linkedVia: link.via,
      issue: publicIssue(issue),
      round: roundOf(issue),
      page: publicPage(bundle.page),
      techpack: publicTechPack(bundle.techpack),
      analysis,
      summary: summarise(analysis),
      verdictLabel: VERDICT_LABEL[analysis.verdict],
      revisionKey: issue.property?.revisionKey || null,
      provenance: { sourcesRead, statementsRead },
    };
  }

  async function linkTechPack(issueKey, pageRef) {
    const issue = await loadIssue(issueKey);
    const pageId = extractPageId(pageRef);
    if (!pageId) throw new GuardianError('Paste a Confluence page URL or page ID.', { code: 'BAD_INPUT' });
    const bundle = await loadTechPack(pageId);
    if (!bundle.techpack.poms.length) {
      throw new GuardianError(`"${bundle.page.title}" has no points-of-measure table, so it can't be used as a tech pack yet.`, { code: 'NOT_A_TECH_PACK' });
    }
    await setIssueProperty(client, issue.key, {
      ...(issue.property || {}),
      pageId: bundle.page.id,
      role: issue.property?.role || 'sample',
      round: roundOf(issue),
      styleNo: bundle.techpack.meta.styleNo || '',
    });
    return { issueKey: issue.key, page: publicPage(bundle.page) };
  }

  async function reviewStyle(pageRef) {
    const bundle = await loadTechPack(pageRef);
    const issues = await searchIssues(
      client,
      `issue.property[techpackGuardian].pageId = "${bundle.page.id}" ORDER BY created ASC`,
      { fields: ['summary', 'status', 'created', 'description', 'reporter'], max: 25 },
    );
    const rounds = [];
    const revisions = [];
    for (const it of issues) {
      if (it.property?.role === 'revision') {
        revisions.push({ key: it.key, summary: it.summary, status: it.status, round: it.property.round });
        continue;
      }
      const issue = await getIssue(client, it.key, await baseUrl());
      const { analysis } = await analyzeLoaded(issue, bundle);
      rounds.push({
        key: issue.key,
        url: issue.url,
        summary: issue.summary,
        status: issue.status,
        round: roundOf(issue),
        verdict: analysis.verdict,
        verdictLabel: VERDICT_LABEL[analysis.verdict],
        summaryText: summarise(analysis),
        counts: analysis.counts,
        score: analysis.score,
        analysis,
      });
    }
    rounds.sort((a, b) => a.round - b.round);
    const recurring = recurringIssues(rounds);
    return {
      page: publicPage(bundle.page),
      techpack: publicTechPack(bundle.techpack),
      rounds: rounds.map(({ analysis, ...r }) => r),
      revisions,
      recurring,
    };
  }

  async function draftRevision(issueKey) {
    const result = await analyzeIssue(issueKey);
    if (!result.linked) throw new GuardianError(result.message, { code: 'NOT_LINKED' });
    const { techpack } = await loadTechPack(result.page.id);
    const draft = buildRevisionRequest({ analysis: result.analysis, techpack, issue: result.issue, page: result.page, round: result.round });
    return { result, techpack, draft };
  }

  async function createRevisionRequest(issueKey, { postComment = true, force = false } = {}) {
    const issue = await loadIssue(issueKey);
    if (issue.property?.revisionKey && !force) {
      return {
        alreadyExists: true,
        revisionKey: issue.property.revisionKey,
        revisionUrl: (await baseUrl()) ? `${await baseUrl()}/browse/${issue.property.revisionKey}` : null,
        message: `A revision request already exists for ${issue.key}: ${issue.property.revisionKey}.`,
      };
    }
    const { result, draft } = await draftRevision(issue.key);
    if (result.analysis.verdict === 'APPROVED' || result.analysis.verdict === 'NO_DATA') {
      throw new GuardianError(`${issue.key} has nothing to revise (${result.verdictLabel}).`, { code: 'NOTHING_TO_REVISE' });
    }
    const type = await pickIssueType(client, issue.projectKey);
    const created = await createIssue(client, { projectKey: issue.projectKey, issueTypeId: type.id, summary: draft.summary, description: draft.adf });
    await setIssueProperty(client, created.key, {
      pageId: result.page.id,
      role: 'revision',
      round: draft.nextRound,
      sourceKey: issue.key,
      styleNo: result.techpack.meta.styleNo || '',
    });
    const linked = await linkIssues(client, { inwardKey: issue.key, outwardKey: created.key });
    if (result.page.url) {
      await addRemoteLink(client, created.key, { url: result.page.url, title: result.page.title, summary: 'Tech pack (source of truth)' }).catch(() => null);
    }
    await setIssueProperty(client, issue.key, { ...(issue.property || {}), pageId: result.page.id, role: issue.property?.role || 'sample', round: result.round, revisionKey: created.key });
    let commentId = null;
    if (postComment) {
      const { techpack } = await loadTechPack(result.page.id);
      const c = await addComment(client, issue.key, buildFindingsComment({ analysis: result.analysis, techpack, page: result.page, revisionKey: created.key }));
      commentId = c.id;
    }
    const base = await baseUrl();
    return {
      alreadyExists: false,
      revisionKey: created.key,
      revisionUrl: base ? `${base}/browse/${created.key}` : null,
      summary: draft.summary,
      linkedToSource: linked,
      commentPosted: Boolean(commentId),
      nextRound: draft.nextRound,
    };
  }

  async function postFindings(issueKey) {
    const result = await analyzeIssue(issueKey);
    if (!result.linked) throw new GuardianError(result.message, { code: 'NOT_LINKED' });
    const { techpack } = await loadTechPack(result.page.id);
    const c = await addComment(client, result.issue.key, buildFindingsComment({ analysis: result.analysis, techpack, page: result.page, revisionKey: result.revisionKey }));
    return { issueKey: result.issue.key, commentId: c.id, summary: result.summary };
  }

  async function logOnTechPack(issueKey, { by } = {}) {
    const result = await analyzeIssue(issueKey);
    if (!result.linked) throw new GuardianError(result.message, { code: 'NOT_LINKED' });
    const page = await getPage(client, result.page.id, await baseUrl());
    const entry = revisionLogEntry({ analysis: result.analysis, round: result.round, issueKey: result.issue.key, revisionKey: result.revisionKey, by });
    const { storage, created } = appendRevisionLogRow(page.storage, entry);
    const updated = await updatePageStorage(client, page, storage, `Tech Pack Guardian: round ${result.round} review logged`);
    return { pageId: page.id, pageTitle: page.title, pageUrl: page.url, newVersion: updated.version, entry, createdLogSection: created };
  }

  // Adds the tracker macro to an existing tech pack page (top of the page).
  async function addTrackerToPage(pageRef, trackerMacro) {
    const page = await getPage(client, assertPageId(extractPageId(pageRef) || pageRef), await baseUrl());
    if (page.storage.includes('/static/sample-round-tracker')) return { pageId: page.id, alreadyPresent: true };
    const macro = trackerMacroStorage(trackerMacro);
    if (!macro) throw new GuardianError('Missing app or environment ID for the tracker macro.', { code: 'BAD_INPUT' });
    const updated = await updatePageStorage(client, page, `<h2>Sample round tracker</h2>${macro}${page.storage}`, 'Tech Pack Guardian: added sample round tracker');
    return { pageId: page.id, alreadyPresent: false, newVersion: updated.version };
  }

  async function relatedContext({ issueKey, pageRef, cloudId }) {
    let issue = null;
    let pageId = pageRef ? extractPageId(pageRef) : null;
    if (issueKey) {
      issue = await loadIssue(issueKey);
      if (!pageId) pageId = (await findTechPackForIssue(issue))?.pageId || null;
    }
    let page = null;
    if (pageId) page = await getPage(client, assertPageId(pageId), await baseUrl());
    const graph = await graphContext(client, { cloudId, pageId: page?.id, spaceId: page?.spaceId, issueId: issue?.id });
    return { issue: issue ? publicIssue(issue) : null, page: page ? publicPage(page) : null, graph };
  }

  async function seedDemo({ projectKey, spaceId, trackerMacro }) {
    if (!/^[A-Z][A-Z0-9_]+$/.test(String(projectKey || ''))) throw new GuardianError('Choose a Jira project.', { code: 'BAD_INPUT' });
    if (!/^\d+$/.test(String(spaceId || ''))) throw new GuardianError('Choose a Confluence space.', { code: 'BAD_INPUT' });
    const base = await baseUrl();
    let title = TECH_PACK_TITLE;
    for (let n = 2; n < 20 && (await findPageByTitle(client, spaceId, title)); n += 1) title = `${TECH_PACK_TITLE} (demo ${n})`;
    const page = await createPage(client, { spaceId, title, storage: techPackStorage({ trackerMacro }) }, base);
    const type = await pickIssueType(client, projectKey);
    const created = [];
    for (const round of sampleRounds(page.url)) {
      const issue = await createIssue(client, { projectKey, issueTypeId: type.id, summary: round.summary, description: round.description });
      await setIssueProperty(client, issue.key, { pageId: page.id, role: 'sample', round: round.round, styleNo: STYLE.styleNo });
      if (page.url) await addRemoteLink(client, issue.key, { url: page.url, title: page.title, summary: 'Tech pack (source of truth)' }).catch(() => null);
      for (const comment of round.comments) await addComment(client, issue.key, comment);
      created.push({ key: issue.key, round: round.round, summary: round.summary, url: base ? `${base}/browse/${issue.key}` : null });
    }
    if (created.length > 1) await linkIssues(client, { inwardKey: created[0].key, outwardKey: created[1].key });
    return { page: { id: page.id, title: page.title, url: page.url }, issues: created };
  }

  return { addTrackerToPage, analyzeIssue, linkTechPack, reviewStyle, draftRevision, createRevisionRequest, postFindings, logOnTechPack, relatedContext, seedDemo, loadTechPack };
}

export function isGuardianComment(adf) {
  return adfToText(adf).trimStart().startsWith(GUARDIAN_COMMENT_PREFIX);
}

function publicIssue(issue) {
  return { id: issue.id, key: issue.key, summary: issue.summary, status: issue.status, projectKey: issue.projectKey, url: issue.url };
}

function publicPage(page) {
  return { id: page.id, title: page.title, url: page.url, spaceId: page.spaceId, version: page.version };
}

export function publicTechPack(tp) {
  return {
    style: styleLabel(tp),
    meta: tp.meta,
    unit: tp.unit,
    sizes: tp.sizes,
    pomCount: tp.poms.length,
    bomCount: tp.bom.length,
    constructionCount: tp.construction.length,
    warnings: tp.warnings,
  };
}
