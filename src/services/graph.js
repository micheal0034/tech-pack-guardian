// Teamwork Graph: who owns the tech pack, who has worked on it, which teams
// are attached to its space, and which work items are linked to the sample
// round. Uses curated queries only (no raw Cypher), as the API requires for
// new apps. Every query is independent so one failure never hides the rest.

import { confluencePageAri, jiraIssueAri } from '../core/linking.js';

const USERS_FIELDS = `edges { node { __typename ... on AtlassianUser { accountId name } } }`;

export const QUERIES = {
  pageOwners: `query techpackguardian_pageOwners($id: ID!) {
  confluencePageOwners(id: $id, first: 5) { ${USERS_FIELDS} }
}`,
  pageContributors: `query techpackguardian_pageContributors($id: ID!) {
  confluencePageContributors(id: $id, first: 10) { ${USERS_FIELDS} }
}`,
  linkedWorkItems: `query techpackguardian_linkedWorkItems($id: ID!) {
  jiraWorkItemHierarchy(id: $id, kinds: [LINKED, PARENT, CHILD], first: 25) {
    edges { node { __typename ... on JiraWorkItem { id key summary webUrl status { name } } } }
  }
}`,
  spaceTeams: `query techpackguardian_spaceTeams($spaceAri: ID!) {
  atlassianTeamsBySpace(spaceAri: $spaceAri, first: 10) {
    edges { node { __typename ... on AtlassianTeam { id displayName } } }
  }
}`,
};

const opName = (q) => q.match(/query\s+(\w+)/)[1];

function nodes(data, field) {
  return (data?.[field]?.edges || []).map((e) => e?.node).filter(Boolean);
}

async function run(client, key, variables, notes) {
  try {
    return await client.graph(QUERIES[key], variables, opName(QUERIES[key]));
  } catch (e) {
    notes.push(`${key}: ${e.message}`);
    return null;
  }
}

export async function graphContext(client, { cloudId, pageId, spaceId, issueId }) {
  const notes = [];
  const out = { source: 'Teamwork Graph', owners: [], contributors: [], linkedWorkItems: [], teams: [], notes };
  if (!cloudId) {
    notes.push('No cloudId in context; Teamwork Graph lookups skipped.');
    return out;
  }
  const tasks = [];
  if (pageId) {
    const id = confluencePageAri(cloudId, pageId);
    tasks.push(run(client, 'pageOwners', { id }, notes).then((d) => (out.owners = nodes(d, 'confluencePageOwners').filter((n) => n.name))));
    tasks.push(run(client, 'pageContributors', { id }, notes).then((d) => (out.contributors = nodes(d, 'confluencePageContributors').filter((n) => n.name))));
  }
  if (spaceId) {
    const spaceAri = `ari:cloud:confluence:${cloudId}:space/${spaceId}`;
    tasks.push(run(client, 'spaceTeams', { spaceAri }, notes).then((d) => (out.teams = nodes(d, 'atlassianTeamsBySpace').filter((n) => n.displayName))));
  }
  if (issueId) {
    const id = jiraIssueAri(cloudId, issueId);
    tasks.push(run(client, 'linkedWorkItems', { id }, notes).then((d) => (out.linkedWorkItems = nodes(d, 'jiraWorkItemHierarchy').filter((n) => n.key))));
  }
  await Promise.all(tasks);
  out.available = notes.length < tasks.length;
  return out;
}
