// Rovo action handlers. Each one is also exposed as an MCP tool (rovo:mcp) and
// bundled into the reusable "spec-drift-review" Rovo skill.
//
// Inputs come from an LLM and may be wrong or missing, so the Jira/Confluence
// context Rovo passes deterministically always wins, inputs are validated,
// and every call runs as the invoking user (their permissions apply).

import { VERDICT_LABEL } from '../core/drift.js';
import { formatNumber, formatSigned } from '../core/units.js';
import { createClient } from '../services/client.js';
import { createGuardian } from '../services/guardian.js';

function ctxOf(payload) {
  return payload?.context || {};
}

function issueKeyFrom(payload) {
  return (payload?.issueKey && String(payload.issueKey).trim()) || ctxOf(payload).jira?.issueKey || null;
}

function pageRefFrom(payload) {
  return (payload?.pageRef && String(payload.pageRef).trim()) || ctxOf(payload).confluence?.contentId || null;
}

async function safely(fn) {
  try {
    return await fn();
  } catch (e) {
    return { ok: false, error: e.message, hint: e.code === 'BAD_INPUT' ? 'Ask the user for the Jira issue key (e.g. SMP-12) or the Confluence tech pack URL.' : undefined };
  }
}

// Compact, agent-friendly shape: small enough for the model, complete enough to cite.
function compactAnalysis(result) {
  const a = result.analysis;
  return {
    ok: true,
    issue: result.issue,
    round: result.round,
    techPack: { title: result.page.title, url: result.page.url, version: result.techpack.meta?.version || null, style: result.techpack.style },
    sampleSize: a.sampleSize,
    unit: a.unit,
    verdict: VERDICT_LABEL[a.verdict],
    summary: result.summary,
    scorePercentInTolerance: a.score,
    counts: a.counts,
    outOfTolerance: a.measurements
      .filter((m) => m.status === 'FAIL')
      .map((m) => ({ pom: m.code, name: m.name, size: m.size, spec: m.spec, measured: m.measured, delta: formatSigned(m.delta), tolerance: `-${formatNumber(m.tolMinus)}/+${formatNumber(m.tolPlus)}`, toleranceUsedPercent: m.toleranceUsed, source: m.source?.kind })),
    atRisk: a.measurements
      .filter((m) => m.status === 'AT_RISK')
      .map((m) => ({ pom: m.code, name: m.name, size: m.size, spec: m.spec, measured: m.measured, delta: formatSigned(m.delta), toleranceUsedPercent: m.toleranceUsed })),
    notMeasured: a.notMeasured.map((n) => `${n.code} ${n.name} (${n.size})`),
    bomDeviations: a.bom.map((b) => ({ component: b.component, spec: b.spec, factoryReported: b.reported, quote: b.quote })),
    constructionDeviations: a.construction.map((c) => ({ area: c.area, check: c.metric, spec: c.spec, factoryReported: c.reported, quote: c.quote })),
    factoryQuestions: a.questions.map((q) => q.text),
    corrections: a.corrections,
    existingRevisionRequest: result.revisionKey,
    linkedVia: result.linkedVia,
  };
}

export async function getTechPack(payload) {
  return safely(async () => {
    const guardian = createGuardian(createClient());
    let pageRef = pageRefFrom(payload);
    if (!pageRef && issueKeyFrom(payload)) {
      const r = await guardian.analyzeIssue(issueKeyFrom(payload));
      if (!r.linked) return { ok: false, error: r.message };
      pageRef = r.page.id;
    }
    if (!pageRef) return { ok: false, error: 'No tech pack given.', hint: 'Ask for the Confluence tech pack URL or a Jira sample-round issue key.' };
    const { page, techpack } = await guardian.loadTechPack(pageRef);
    return {
      ok: true,
      page: { id: page.id, title: page.title, url: page.url, version: page.version },
      meta: techpack.meta,
      unit: techpack.unit,
      sizes: techpack.sizes,
      pointsOfMeasure: techpack.poms.map((p) => ({ pom: p.code, name: p.name, tolerance: `-${p.tolMinus}/+${p.tolPlus}`, specs: p.specs })),
      billOfMaterials: techpack.bom,
      construction: techpack.construction.map((c) => ({ area: c.area, requirement: c.requirement })),
      revisionLog: techpack.revisions,
      warnings: techpack.warnings,
    };
  });
}

export async function analyzeSampleRound(payload) {
  return safely(async () => {
    const key = issueKeyFrom(payload);
    if (!key) return { ok: false, error: 'No sample-round issue given.', hint: 'Ask the user which Jira issue holds the factory feedback.' };
    const result = await createGuardian(createClient()).analyzeIssue(key);
    if (!result.linked) return { ok: false, error: result.message, hint: 'Ask for the Confluence tech pack URL, then call link-tech-pack.' };
    return compactAnalysis(result);
  });
}

export async function reviewStyleHistory(payload) {
  return safely(async () => {
    const guardian = createGuardian(createClient());
    let pageRef = pageRefFrom(payload);
    if (!pageRef && issueKeyFrom(payload)) {
      const r = await guardian.analyzeIssue(issueKeyFrom(payload));
      if (!r.linked) return { ok: false, error: r.message };
      pageRef = r.page.id;
    }
    if (!pageRef) return { ok: false, error: 'No tech pack given.', hint: 'Ask for the Confluence tech pack URL.' };
    const review = await guardian.reviewStyle(pageRef);
    return {
      ok: true,
      techPack: { title: review.page.title, url: review.page.url, style: review.techpack.style },
      rounds: review.rounds.map((r) => ({ key: r.key, round: r.round, status: r.status, verdict: r.verdictLabel, summary: r.summaryText, url: r.url })),
      revisionRequests: review.revisions,
      recurringProblems: review.recurring.map((s) => ({ pom: s.code, name: s.name, failures: s.failures, byRound: s.points.map((p) => `R${p.round}: ${formatSigned(p.delta)} (${p.status})`) })),
    };
  });
}

export async function findRelatedContext(payload) {
  return safely(async () => {
    const res = await createGuardian(createClient()).relatedContext({
      issueKey: issueKeyFrom(payload),
      pageRef: pageRefFrom(payload),
      cloudId: ctxOf(payload).cloudId,
    });
    return {
      ok: true,
      issue: res.issue,
      techPack: res.page,
      specOwners: res.graph.owners.map((u) => u.name),
      specContributors: res.graph.contributors.map((u) => u.name),
      teams: res.graph.teams.map((t) => t.displayName),
      linkedWorkItems: res.graph.linkedWorkItems.map((w) => ({ key: w.key, summary: w.summary, status: w.status?.name, url: w.webUrl })),
      notes: res.graph.notes,
      source: 'Atlassian Teamwork Graph (curated queries, filtered to what you can see)',
    };
  });
}

export async function draftRevisionRequest(payload) {
  return safely(async () => {
    const key = issueKeyFrom(payload);
    if (!key) return { ok: false, error: 'No sample-round issue given.' };
    const { result, draft } = await createGuardian(createClient()).draftRevision(key);
    return {
      ok: true,
      issue: result.issue,
      proposedSummary: draft.summary,
      nextRound: draft.nextRound,
      draftMarkdown: draft.markdown,
      existingRevisionRequest: result.revisionKey,
      note: 'This is a preview only. Nothing was created. Call create-revision-request after the user confirms.',
    };
  });
}

export async function createRevisionRequest(payload) {
  return safely(async () => {
    const key = issueKeyFrom(payload);
    if (!key) return { ok: false, error: 'No sample-round issue given.' };
    const postComment = payload?.postComment === undefined ? true : payload.postComment === true || payload.postComment === 'true';
    const res = await createGuardian(createClient()).createRevisionRequest(key, { postComment });
    return { ok: true, ...res };
  });
}

export async function logReviewOnTechPack(payload) {
  return safely(async () => {
    const key = issueKeyFrom(payload);
    if (!key) return { ok: false, error: 'No sample-round issue given.' };
    const res = await createGuardian(createClient()).logOnTechPack(key, { by: 'Tech Pack Guardian (Rovo)' });
    return { ok: true, ...res };
  });
}

export async function linkTechPack(payload) {
  return safely(async () => {
    const key = issueKeyFrom(payload);
    const pageRef = payload?.pageRef;
    if (!key || !pageRef) return { ok: false, error: 'Need both the Jira issue key and the Confluence tech pack URL or ID.' };
    const res = await createGuardian(createClient()).linkTechPack(key, pageRef);
    return { ok: true, ...res };
  });
}
