import { GuardianError, route } from './client.js';
import { PROPERTY_KEY } from '../core/linking.js';

export const ISSUE_KEY_RE = /^[A-Z][A-Z0-9_]+-\d+$/;

export function assertIssueKey(key) {
  const k = String(key || '').trim().toUpperCase();
  if (!ISSUE_KEY_RE.test(k)) throw new GuardianError(`"${key ?? ''}" is not a valid Jira issue key (expected something like SMP-12).`, { code: 'BAD_INPUT' });
  return k;
}

export async function getBaseUrl(client) {
  const info = await client.jira(route`/rest/api/3/serverInfo`, { label: 'Read site info' });
  return info?.baseUrl?.replace(/\/$/, '') || '';
}

export async function getIssue(client, key, baseUrl = '') {
  const issue = await client.jira(
    route`/rest/api/3/issue/${key}?fields=summary,description,status,issuetype,project,created,issuelinks,reporter&properties=${PROPERTY_KEY}`,
    { label: `Read issue ${key}` },
  );
  return {
    id: issue.id,
    key: issue.key,
    summary: issue.fields?.summary || '',
    status: issue.fields?.status?.name || '',
    statusCategory: issue.fields?.status?.statusCategory?.key || '',
    issueType: issue.fields?.issuetype?.name || '',
    projectKey: issue.fields?.project?.key || '',
    created: issue.fields?.created || null,
    description: issue.fields?.description || null,
    reporter: issue.fields?.reporter?.displayName || null,
    property: issue.properties?.[PROPERTY_KEY] || null,
    url: baseUrl ? `${baseUrl}/browse/${issue.key}` : null,
  };
}

export async function getComments(client, key) {
  const out = [];
  let startAt = 0;
  for (let page = 0; page < 5; page += 1) {
    const res = await client.jira(route`/rest/api/3/issue/${key}/comment?orderBy=created&startAt=${startAt}&maxResults=100`, {
      label: `Read comments on ${key}`,
    });
    for (const c of res?.comments || []) {
      out.push({ id: c.id, author: c.author?.displayName || null, created: c.created, adf: c.body });
    }
    startAt += res?.comments?.length || 0;
    if (!res || startAt >= (res.total ?? 0) || !res.comments?.length) break;
  }
  return out;
}

export async function getRemoteLinkUrls(client, key) {
  const links = await client.jira(route`/rest/api/3/issue/${key}/remotelink`, { label: `Read links on ${key}` });
  return (links || []).map((l) => l.object?.url).filter(Boolean);
}

export async function setIssueProperty(client, key, value) {
  await client.jira(route`/rest/api/3/issue/${key}/properties/${PROPERTY_KEY}`, { method: 'PUT', body: value, label: `Save link on ${key}` });
  return value;
}

export async function searchIssues(client, jql, { fields = ['summary', 'status', 'created'], max = 50 } = {}) {
  const res = await client.jira(route`/rest/api/3/search/jql`, {
    method: 'POST',
    body: { jql, fields, properties: [PROPERTY_KEY], maxResults: max },
    label: 'Search issues',
  });
  return (res?.issues || []).map((i) => ({
    id: i.id,
    key: i.key,
    summary: i.fields?.summary || '',
    status: i.fields?.status?.name || '',
    created: i.fields?.created || null,
    property: i.properties?.[PROPERTY_KEY] || null,
  }));
}

export async function listProjects(client) {
  const res = await client.jira(route`/rest/api/3/project/search?action=create&maxResults=50&orderBy=name`, { label: 'List projects' });
  return (res?.values || []).map((p) => ({ key: p.key, name: p.name, id: p.id }));
}

export async function pickIssueType(client, projectKey) {
  const res = await client.jira(route`/rest/api/3/issue/createmeta/${projectKey}/issuetypes?maxResults=50`, { label: `Read issue types for ${projectKey}` });
  const types = (res?.issueTypes || res?.values || []).filter((t) => !t.subtask);
  if (!types.length) throw new GuardianError(`Project ${projectKey} has no issue types you can create.`, { code: 'NO_ISSUE_TYPE' });
  return types.find((t) => /^task$/i.test(t.name)) || types.find((t) => /story|bug/i.test(t.name)) || types[0];
}

export async function createIssue(client, { projectKey, issueTypeId, summary, description }) {
  const res = await client.jira(route`/rest/api/3/issue`, {
    method: 'POST',
    body: { fields: { project: { key: projectKey }, issuetype: { id: issueTypeId }, summary, description } },
    label: 'Create issue',
  });
  return { id: res.id, key: res.key };
}

export async function addComment(client, key, adf) {
  const res = await client.jira(route`/rest/api/3/issue/${key}/comment`, { method: 'POST', body: { body: adf }, label: `Comment on ${key}` });
  return { id: res?.id };
}

export async function linkIssues(client, { inwardKey, outwardKey, type = 'Relates' }) {
  try {
    await client.jira(route`/rest/api/3/issueLink`, {
      method: 'POST',
      body: { type: { name: type }, inwardIssue: { key: inwardKey }, outwardIssue: { key: outwardKey } },
      label: 'Link issues',
    });
    return true;
  } catch (e) {
    // Issue linking can be disabled on a site; the rest of the flow still works.
    return false;
  }
}

export async function addRemoteLink(client, key, { url, title, summary }) {
  await client.jira(route`/rest/api/3/issue/${key}/remotelink`, {
    method: 'POST',
    body: {
      globalId: `techpack-guardian:${url}`,
      relationship: 'tech pack',
      object: { url, title, summary },
    },
    label: `Link tech pack on ${key}`,
  });
}
