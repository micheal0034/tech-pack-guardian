// Finding which Confluence tech pack a Jira sample-round issue belongs to.

export const PROPERTY_KEY = 'techpackGuardian';

// Accepts a raw page ID, a Confluence page URL (any of the common shapes) or
// a tiny link-free string containing one of those.
export function extractPageId(value) {
  if (value === null || value === undefined) return null;
  const s = String(value).trim();
  if (/^\d{3,}$/.test(s)) return s;
  const patterns = [
    /\/wiki\/spaces\/[^/]+\/pages\/(?:edit-v2\/)?(\d+)/,
    /\/wiki\/pages\/(?:edit-v2\/|viewpage\.action\?pageId=)?(\d+)/,
    /[?&]pageId=(\d+)/,
    /\/pages\/(\d+)/,
  ];
  for (const re of patterns) {
    const m = s.match(re);
    if (m) return m[1];
  }
  return null;
}

export function pageIdFromUrls(urls = []) {
  for (const u of urls) {
    if (!/\/wiki\//.test(u) && !/pageId=/.test(u)) continue;
    const id = extractPageId(u);
    if (id) return id;
  }
  return null;
}

export function jiraIssueAri(cloudId, issueId) {
  return `ari:cloud:jira:${cloudId}:issue/${issueId}`;
}

export function confluencePageAri(cloudId, pageId) {
  return `ari:cloud:confluence:${cloudId}:page/${pageId}`;
}

// Builds per-POM series across rounds so recurring problems stand out.
// rounds: [{ round, key, analysis }]
export function recurringIssues(rounds) {
  const byPom = new Map();
  for (const r of rounds) {
    for (const m of r.analysis?.measurements || []) {
      if (m.size !== r.analysis.sampleSize) continue;
      if (!byPom.has(m.code)) byPom.set(m.code, { code: m.code, name: m.name, points: [] });
      byPom.get(m.code).points.push({ round: r.round, key: r.key, delta: m.delta, status: m.status, measured: m.measured, spec: m.spec });
    }
  }
  return [...byPom.values()]
    .map((s) => ({ ...s, points: s.points.sort((a, b) => a.round - b.round), failures: s.points.filter((p) => p.status === 'FAIL').length }))
    .filter((s) => s.points.some((p) => p.status !== 'PASS'))
    .sort((a, b) => b.failures - a.failures || a.code.localeCompare(b.code));
}
