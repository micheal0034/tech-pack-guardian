// In-memory Atlassian site that speaks the same REST routes the app uses, so
// orchestration can be tested end to end without a network.

export function createFakeSite({ baseUrl = 'https://acme.atlassian.net' } = {}) {
  const state = {
    issues: new Map(), // key -> { id, key, fields, properties, comments, remoteLinks }
    pages: new Map(), // id -> { id, title, spaceId, version, storage }
    spaces: [{ id: '98304', key: 'PD', name: 'Product Development', type: 'global' }],
    projects: [{ id: '10000', key: 'SMP', name: 'Sampling' }],
    links: [],
    calls: [],
    graphCalls: [],
    nextIssue: 1,
    nextPage: 400000,
    graphResponses: {},
  };

  function addIssue({ summary, description, properties = {}, comments = [], projectKey = 'SMP' }) {
    const n = state.nextIssue++;
    const key = `${projectKey}-${n}`;
    state.issues.set(key, {
      id: String(10000 + n),
      key,
      fields: {
        summary,
        description,
        status: { name: 'To Do', statusCategory: { key: 'new' } },
        issuetype: { name: 'Task' },
        project: { key: projectKey },
        created: new Date(2026, 11, n).toISOString(),
        reporter: { displayName: 'Dana Product' },
      },
      properties: { ...properties },
      comments: comments.map((body, i) => ({ id: `${n}0${i}`, author: { displayName: 'Factory QC' }, created: new Date(2026, 11, n, i + 1).toISOString(), body })),
      remoteLinks: [],
    });
    return key;
  }

  function addPage({ title, storage, spaceId = '98304' }) {
    const id = String(state.nextPage++);
    state.pages.set(id, { id, title, spaceId, version: 1, storage });
    return id;
  }

  const notFound = (what) => {
    const e = new Error(`${what} not found (404)`);
    e.status = 404;
    throw e;
  };

  const pageJson = (p) => ({
    id: p.id,
    title: p.title,
    spaceId: p.spaceId,
    version: { number: p.version },
    body: { storage: { value: p.storage } },
    _links: { webui: `/spaces/PD/pages/${p.id}`, base: `${baseUrl}/wiki` },
  });

  const client = {
    async jira(r, { method = 'GET', body } = {}) {
      state.calls.push({ product: 'jira', method, route: r, body });
      const [path, query = ''] = r.split('?');
      const params = new URLSearchParams(query);
      let m;
      if (path === '/rest/api/3/serverInfo') return { baseUrl };
      if (path === '/rest/api/3/project/search') return { values: state.projects };
      if ((m = path.match(/^\/rest\/api\/3\/issue\/createmeta\/([^/]+)\/issuetypes$/))) {
        return { issueTypes: [{ id: '10001', name: 'Epic', subtask: false }, { id: '10002', name: 'Task', subtask: false }, { id: '10003', name: 'Sub-task', subtask: true }] };
      }
      if (path === '/rest/api/3/issue' && method === 'POST') {
        const key = addIssue({ summary: body.fields.summary, description: body.fields.description, projectKey: body.fields.project.key });
        return { id: state.issues.get(key).id, key };
      }
      if (path === '/rest/api/3/issueLink' && method === 'POST') {
        state.links.push(body);
        return null;
      }
      if (path === '/rest/api/3/search/jql' && method === 'POST') {
        const pageId = (body.jql.match(/pageId = "(\d+)"/) || [])[1];
        const issues = [...state.issues.values()].filter((i) => !pageId || String(i.properties.techpackGuardian?.pageId) === pageId);
        return { issues: issues.map((i) => ({ id: i.id, key: i.key, fields: i.fields, properties: { techpackGuardian: i.properties.techpackGuardian } })) };
      }
      if ((m = path.match(/^\/rest\/api\/3\/issue\/([^/]+)(\/.*)?$/))) {
        const key = decodeURIComponent(m[1]);
        const issue = state.issues.get(key) || notFound(`Issue ${key}`);
        const sub = m[2] || '';
        if (!sub && method === 'GET') {
          const props = params.get('properties');
          return { id: issue.id, key: issue.key, fields: issue.fields, properties: props ? { [props]: issue.properties[props] } : {} };
        }
        if (sub === '/comment' && method === 'GET') {
          return { comments: issue.comments, total: issue.comments.length };
        }
        if (sub === '/comment' && method === 'POST') {
          const c = { id: `c${issue.comments.length + 1}`, author: { displayName: 'You' }, created: new Date().toISOString(), body: body.body };
          issue.comments.push(c);
          return { id: c.id };
        }
        if (sub === '/remotelink' && method === 'GET') return issue.remoteLinks;
        if (sub === '/remotelink' && method === 'POST') {
          issue.remoteLinks.push(body);
          return { id: issue.remoteLinks.length };
        }
        if ((m = sub.match(/^\/properties\/(.+)$/)) && method === 'PUT') {
          issue.properties[decodeURIComponent(m[1])] = body;
          return null;
        }
      }
      throw new Error(`Fake site: unhandled Jira ${method} ${r}`);
    },
    async confluence(r, { method = 'GET', body } = {}) {
      state.calls.push({ product: 'confluence', method, route: r, body });
      const [path, query = ''] = r.split('?');
      const params = new URLSearchParams(query);
      let m;
      if (path === '/wiki/api/v2/spaces') return { results: state.spaces };
      if (path === '/wiki/api/v2/pages' && method === 'GET') {
        const hit = [...state.pages.values()].find((p) => p.spaceId === params.get('space-id') && p.title === params.get('title'));
        return { results: hit ? [pageJson(hit)] : [] };
      }
      if (path === '/wiki/api/v2/pages' && method === 'POST') {
        const id = addPage({ title: body.title, storage: body.body.value, spaceId: body.spaceId });
        return pageJson(state.pages.get(id));
      }
      if ((m = path.match(/^\/wiki\/api\/v2\/pages\/(\d+)$/))) {
        const page = state.pages.get(m[1]) || notFound(`Page ${m[1]}`);
        if (method === 'GET') return pageJson(page);
        if (method === 'PUT') {
          if (body.version.number !== page.version + 1) throw new Error('version conflict (409)');
          page.version = body.version.number;
          page.storage = body.body.value;
          return pageJson(page);
        }
      }
      throw new Error(`Fake site: unhandled Confluence ${method} ${r}`);
    },
    async graph(query, variables, operationName) {
      state.graphCalls.push({ query, variables, operationName });
      const field = Object.keys(state.graphResponses).find((f) => query.includes(`${f}(`));
      if (!field) throw new Error('Teamwork Graph: field not available');
      return { [field]: state.graphResponses[field] };
    },
  };

  return { state, client, addIssue, addPage, baseUrl };
}
