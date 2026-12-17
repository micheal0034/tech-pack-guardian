import { GuardianError, route } from './client.js';

export function assertPageId(id) {
  const s = String(id || '').trim();
  if (!/^\d{1,20}$/.test(s)) throw new GuardianError(`"${id ?? ''}" is not a valid Confluence page ID or URL.`, { code: 'BAD_INPUT' });
  return s;
}

function pageUrl(page, baseUrl) {
  const webui = page?._links?.webui;
  if (!webui) return null;
  const base = page?._links?.base || (baseUrl ? `${baseUrl}/wiki` : '');
  return base ? `${base}${webui}` : null;
}

export async function getPage(client, pageId, baseUrl = '') {
  const page = await client.confluence(route`/wiki/api/v2/pages/${pageId}?body-format=storage`, { label: `Read Confluence page ${pageId}` });
  return {
    id: String(page.id),
    title: page.title,
    spaceId: page.spaceId ? String(page.spaceId) : null,
    version: page.version?.number || 1,
    storage: page.body?.storage?.value || '',
    url: pageUrl(page, baseUrl),
  };
}

export async function updatePageStorage(client, page, storage, message) {
  const res = await client.confluence(route`/wiki/api/v2/pages/${page.id}`, {
    method: 'PUT',
    body: {
      id: page.id,
      status: 'current',
      title: page.title,
      body: { representation: 'storage', value: storage },
      version: { number: page.version + 1, message },
    },
    label: `Update Confluence page ${page.id}`,
  });
  return { id: String(res.id), version: res.version?.number };
}

export async function listSpaces(client) {
  const res = await client.confluence(route`/wiki/api/v2/spaces?limit=100&status=current&sort=name`, { label: 'List Confluence spaces' });
  return (res?.results || []).map((s) => ({ id: String(s.id), key: s.key, name: s.name, type: s.type }));
}

export async function findPageByTitle(client, spaceId, title) {
  const res = await client.confluence(route`/wiki/api/v2/pages?space-id=${spaceId}&title=${title}&limit=5`, { label: 'Find page' });
  return res?.results?.[0] || null;
}

export async function createPage(client, { spaceId, title, storage }, baseUrl = '') {
  const res = await client.confluence(route`/wiki/api/v2/pages`, {
    method: 'POST',
    body: { spaceId, status: 'current', title, body: { representation: 'storage', value: storage } },
    label: 'Create Confluence page',
  });
  return { id: String(res.id), title: res.title, url: pageUrl(res, baseUrl) };
}
