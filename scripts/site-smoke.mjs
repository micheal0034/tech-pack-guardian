// Live smoke test: runs the app's real orchestration code against an
// Atlassian site over REST (basic auth), outside Forge. Teamwork Graph is
// skipped because it only accepts Forge user tokens.
//
// Usage:
//   ATLASSIAN_SITE=https://your-site.atlassian.net ATLASSIAN_EMAIL=you@x.com \
//   ATLASSIAN_API_TOKEN=... node scripts/site-smoke.mjs <seed|check|writes|cleanup> [args]
//
//   seed <PROJECT> <SPACE_ID>     create the demo tech pack + sample rounds
//   check <ISSUE_KEY>             analyze a round and review its style (read-only)
//   writes <PROJECT> <SPACE_ID>   seed a throwaway copy, exercise every write, then delete it
//   add-tracker <PAGE_ID>         embed the Sample round tracker macro in an existing page
//
// For seed/add-tracker, set FORGE_APP_ID, FORGE_ENV_ID and FORGE_ENV_TYPE (e.g. DEVELOPMENT)
// so the tracker macro is embedded for that installation.

import { createGuardian } from '../src/services/guardian.js';

const site = process.env.ATLASSIAN_SITE?.replace(/\/$/, '');
const auth = Buffer.from(`${process.env.ATLASSIAN_EMAIL}:${process.env.ATLASSIAN_API_TOKEN}`).toString('base64');
if (!site || !process.env.ATLASSIAN_API_TOKEN) {
  console.error('Set ATLASSIAN_SITE, ATLASSIAN_EMAIL and ATLASSIAN_API_TOKEN');
  process.exit(1);
}

async function call(r, { method = 'GET', body, label = 'request' } = {}) {
  const path = typeof r === 'string' ? r : r.value;
  const res = await fetch(`${site}${path}`, {
    method,
    headers: { Authorization: `Basic ${auth}`, Accept: 'application/json', ...(body !== undefined ? { 'Content-Type': 'application/json' } : {}) },
    body: body !== undefined ? JSON.stringify(body) : undefined,
  });
  const text = await res.text();
  if (!res.ok) throw new Error(`${label} failed (${res.status}): ${text.slice(0, 300)}`);
  return text ? JSON.parse(text) : null;
}

const client = {
  jira: call,
  confluence: call,
  async graph() {
    throw new Error('Teamwork Graph needs a Forge user token (skipped in smoke test)');
  },
};

const guardian = createGuardian(client);
const [cmd, a, b] = process.argv.slice(2);
const sleep = (ms) => new Promise((r) => setTimeout(r, ms));

async function check(key) {
  const res = await guardian.analyzeIssue(key);
  console.log(`${key}: linked=${res.linked} via ${res.linkedVia} · round ${res.round} · ${res.summary}`);
  const review = await guardian.reviewStyle(res.page.id);
  console.log(`Style review: ${review.rounds.length} round(s), ${review.revisions.length} revision request(s), recurring: ${review.recurring.map((s) => `${s.code}×${s.failures}`).join(', ')}`);
  const { draft } = await guardian.draftRevision(key);
  console.log(`Draft: ${draft.summary}`);
  return res;
}

const trackerMacro = process.env.FORGE_APP_ID
  ? { appId: process.env.FORGE_APP_ID, environmentId: process.env.FORGE_ENV_ID, environmentType: process.env.FORGE_ENV_TYPE }
  : undefined;

if (cmd === 'seed') {
  const res = await guardian.seedDemo({ projectKey: a, spaceId: b, trackerMacro });
  console.log(JSON.stringify(res, null, 2));
} else if (cmd === 'add-tracker') {
  console.log(JSON.stringify(await guardian.addTrackerToPage(a, trackerMacro)));
} else if (cmd === 'check') {
  await check(a);
} else if (cmd === 'writes') {
  const seeded = await guardian.seedDemo({ projectKey: a, spaceId: b });
  console.log(`Seeded throwaway copy: ${seeded.page.title} + ${seeded.issues.map((i) => i.key).join(', ')}`);
  const round2 = seeded.issues[1].key;
  await sleep(5000); // property indexing
  await check(round2);
  const created = await guardian.createRevisionRequest(round2);
  console.log(`Created revision request: ${JSON.stringify(created)}`);
  const again = await guardian.createRevisionRequest(round2);
  console.log(`Second call (should not duplicate): alreadyExists=${again.alreadyExists} ${again.revisionKey}`);
  const logged = await guardian.logOnTechPack(round2, { by: 'Smoke test' });
  console.log(`Logged on tech pack: version ${logged.newVersion} · ${logged.entry.change}`);
  const after = await guardian.analyzeIssue(round2);
  console.log(`Re-analysis after our own comment: ${after.summary}`);
  await sleep(5000);
  const review = await guardian.reviewStyle(seeded.page.id);
  console.log(`Review now lists revision requests: ${review.revisions.map((r) => r.key).join(', ')}`);
  for (const key of [...seeded.issues.map((i) => i.key), created.revisionKey]) {
    await call(`/rest/api/3/issue/${key}`, { method: 'DELETE', label: `delete ${key}` });
  }
  await call(`/wiki/api/v2/pages/${seeded.page.id}`, { method: 'DELETE', label: 'delete page' });
  await call(`/wiki/api/v2/pages/${seeded.page.id}?purge=true`, { method: 'DELETE', label: 'purge page' }).catch(() => null);
  console.log('Cleaned up throwaway copy.');
} else {
  console.error('Unknown command. Use seed | check | writes');
  process.exit(1);
}
