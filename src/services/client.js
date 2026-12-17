// Thin wrapper around @forge/api so every product call goes through one place:
// consistent error handling, JSON parsing, and easy faking in tests.
// All calls run as the current user, so Jira/Confluence permissions apply.

import api, { route } from '@forge/api';

export class GuardianError extends Error {
  constructor(message, { status = 400, code = 'GUARDIAN_ERROR', details } = {}) {
    super(message);
    this.name = 'GuardianError';
    this.status = status;
    this.code = code;
    this.details = details;
  }
}

async function handle(res, label) {
  if (res.status === 204) return null;
  const textBody = await res.text();
  let body = null;
  try {
    body = textBody ? JSON.parse(textBody) : null;
  } catch {
    body = textBody;
  }
  if (!res.ok) {
    const msg =
      body?.errorMessages?.join(' ') ||
      (body?.errors && typeof body.errors === 'object' && !Array.isArray(body.errors) && Object.values(body.errors).join(' ')) ||
      body?.errors?.[0]?.title ||
      body?.message ||
      res.statusText ||
      'Request failed';
    const hint = res.status === 403 || res.status === 401 ? ' (check that you have permission and that the app is installed on this product)' : '';
    throw new GuardianError(`${label} failed (${res.status}): ${msg}${hint}`, { status: res.status, code: 'UPSTREAM' });
  }
  return body;
}

const jsonInit = (method, body) => ({
  method,
  headers: { Accept: 'application/json', 'Content-Type': 'application/json' },
  ...(body !== undefined ? { body: JSON.stringify(body) } : {}),
});

export function createClient(actor = api.asUser()) {
  return {
    async jira(r, { method = 'GET', body, label = 'Jira request' } = {}) {
      const res = await actor.requestJira(r, method === 'GET' ? { headers: { Accept: 'application/json' } } : jsonInit(method, body));
      return handle(res, label);
    },
    async confluence(r, { method = 'GET', body, label = 'Confluence request' } = {}) {
      const res = await actor.requestConfluence(r, method === 'GET' ? { headers: { Accept: 'application/json' } } : jsonInit(method, body));
      return handle(res, label);
    },
    async graph(query, variables, operationName) {
      if (typeof actor.requestTeamworkGraph !== 'function') {
        throw new GuardianError('Teamwork Graph API is not available in this runtime', { code: 'TWG_UNAVAILABLE' });
      }
      const res = await actor.requestTeamworkGraph(query, variables, operationName);
      const json = await res.json();
      // TWG returns HTTP 200 for many failures; treat errors as failures.
      if (json?.errors?.length) {
        throw new GuardianError(`Teamwork Graph: ${json.errors.map((e) => e.message).join('; ')}`, { code: 'TWG_ERROR' });
      }
      return json?.data || null;
    },
  };
}

export { route };
