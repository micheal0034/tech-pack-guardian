// Resolvers for the UI Kit surfaces (Jira issue panel, Jira global page,
// Confluence macro). They share the same orchestration as the Rovo actions.

import Resolver from '@forge/resolver';
import { getAppContext } from '@forge/api';
import { createClient } from '../services/client.js';
import { createGuardian } from '../services/guardian.js';
import { listProjects } from '../services/jira.js';
import { listSpaces } from '../services/confluence.js';

const resolver = new Resolver();

const guardian = () => createGuardian(createClient());

// Every resolver returns { ok, data } or { ok: false, error } so the UI can
// render a friendly message instead of a generic crash.
const wrap = (fn) => async (req) => {
  try {
    return { ok: true, data: await fn(req) };
  } catch (e) {
    console.error(e);
    return { ok: false, error: e.message || 'Something went wrong', code: e.code || 'ERROR' };
  }
};

const issueKeyOf = (req) => req.context?.extension?.issue?.key || req.payload?.issueKey;
const contentIdOf = (req) => req.context?.extension?.content?.id || req.payload?.pageId;

resolver.define('getIssueAnalysis', wrap((req) => guardian().analyzeIssue(issueKeyOf(req))));
resolver.define('linkTechPack', wrap((req) => guardian().linkTechPack(issueKeyOf(req), req.payload?.pageRef)));
resolver.define('createRevisionRequest', wrap((req) => guardian().createRevisionRequest(issueKeyOf(req), { postComment: req.payload?.postComment !== false })));
resolver.define('postFindings', wrap((req) => guardian().postFindings(issueKeyOf(req))));
resolver.define('logOnTechPack', wrap((req) => guardian().logOnTechPack(issueKeyOf(req), { by: 'Tech Pack Guardian' })));
resolver.define('draftRevision', wrap(async (req) => {
  const { draft } = await guardian().draftRevision(issueKeyOf(req));
  return { summary: draft.summary, markdown: draft.markdown, nextRound: draft.nextRound };
}));
resolver.define('getRelatedContext', wrap((req) =>
  guardian().relatedContext({ issueKey: issueKeyOf(req), pageRef: req.payload?.pageId, cloudId: req.context?.cloudId }),
));

resolver.define('getStyleReview', wrap((req) => guardian().reviewStyle(contentIdOf(req))));
resolver.define('getPageContext', wrap((req) => guardian().relatedContext({ pageRef: contentIdOf(req), cloudId: req.context?.cloudId })));

resolver.define('getSetupOptions', wrap(async () => {
  const client = createClient();
  const [projects, spaces] = await Promise.all([
    listProjects(client),
    listSpaces(client).catch((e) => ({ error: e.message })),
  ]);
  return { projects, spaces: Array.isArray(spaces) ? spaces : [], spacesError: Array.isArray(spaces) ? null : spaces.error };
}));
// IDs of this installation, so seeded tech packs can embed the tracker macro.
function trackerMacroIds() {
  try {
    const ctx = getAppContext();
    return { appId: ctx.appAri.appId, environmentId: ctx.environmentAri.environmentId, environmentType: ctx.environmentType };
  } catch {
    return null;
  }
}

resolver.define('seedDemo', wrap((req) =>
  guardian().seedDemo({ projectKey: req.payload?.projectKey, spaceId: req.payload?.spaceId, trackerMacro: trackerMacroIds() }),
));
resolver.define('reviewByPage', wrap((req) => guardian().reviewStyle(req.payload?.pageRef)));

export const handler = resolver.getDefinitions();
