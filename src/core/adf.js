// Atlassian Document Format (ADF) helpers: reading Jira descriptions/comments
// and building rich documents for revision requests and findings comments.

const BLOCK_TYPES = new Set([
  'paragraph', 'heading', 'listItem', 'bulletList', 'orderedList', 'blockquote',
  'codeBlock', 'panel', 'rule', 'tableRow', 'tableCell', 'tableHeader', 'table',
]);

// Plain text of any ADF node. Block nodes are separated by newlines so the
// result can be split into sentences/lines.
export function adfToText(node) {
  if (!node) return '';
  if (typeof node === 'string') return node;
  if (Array.isArray(node)) return node.map(adfToText).join('');
  switch (node.type) {
    case 'text':
      return node.text || '';
    case 'hardBreak':
      return '\n';
    case 'mention':
      return node.attrs?.text || '';
    case 'emoji':
      return node.attrs?.text || node.attrs?.shortName || '';
    case 'inlineCard':
    case 'blockCard':
      return node.attrs?.url ? ` ${node.attrs.url} ` : '';
    case 'status':
      return node.attrs?.text || '';
    case 'date':
      return node.attrs?.timestamp ? new Date(Number(node.attrs.timestamp)).toISOString().slice(0, 10) : '';
    case 'table':
      // Tables are handled separately by adfTables; keep a tab-separated copy
      // so free-text scanning still sees the content.
      return (node.content || [])
        .map((row) => (row.content || []).map((cell) => adfToText(cell.content).trim()).join('\t'))
        .join('\n') + '\n';
    default: {
      const inner = adfToText(node.content || []);
      return BLOCK_TYPES.has(node.type) ? `${inner}\n` : inner;
    }
  }
}

// Returns every table in the document as an array of rows of cell strings.
export function adfTables(doc) {
  const tables = [];
  const walk = (node) => {
    if (!node || typeof node !== 'object') return;
    if (Array.isArray(node)) {
      node.forEach(walk);
      return;
    }
    if (node.type === 'table') {
      tables.push(
        (node.content || []).map((row) =>
          (row.content || []).map((cell) => adfToText(cell.content || []).replace(/\s+/g, ' ').trim()),
        ),
      );
      return;
    }
    walk(node.content);
  };
  walk(doc);
  return tables;
}

// Collects URLs from links and smart cards (used to discover linked tech packs).
export function adfUrls(doc) {
  const urls = new Set();
  const walk = (node) => {
    if (!node || typeof node !== 'object') return;
    if (Array.isArray(node)) return node.forEach(walk);
    if (node.attrs?.url) urls.add(node.attrs.url);
    (node.marks || []).forEach((m) => m.type === 'link' && m.attrs?.href && urls.add(m.attrs.href));
    if (node.type === 'text' && node.text) {
      for (const m of node.text.matchAll(/https?:\/\/[^\s)>\]]+/g)) urls.add(m[0]);
    }
    walk(node.content);
  };
  walk(doc);
  return [...urls];
}

// ---------- builders ----------

export const doc = (...content) => ({ version: 1, type: 'doc', content: content.flat().filter(Boolean) });

export const text = (value, marks) => {
  const node = { type: 'text', text: String(value) };
  if (marks && marks.length) node.marks = marks;
  return node;
};

export const strong = (value) => text(value, [{ type: 'strong' }]);
export const link = (value, href) => text(value, [{ type: 'link', attrs: { href } }]);

export const paragraph = (...content) => ({
  type: 'paragraph',
  content: content.flat().filter(Boolean).map((c) => (typeof c === 'string' ? text(c) : c)),
});

export const heading = (level, value) => ({ type: 'heading', attrs: { level }, content: [text(value)] });

export const status = (value, color) => ({
  type: 'status',
  attrs: { text: value, color, localId: `tpg-${Math.random().toString(36).slice(2, 10)}` },
});

export const bulletList = (items) => ({
  type: 'bulletList',
  content: items.map((item) => ({
    type: 'listItem',
    content: [Array.isArray(item) || typeof item === 'string' ? paragraph(...[].concat(item)) : item],
  })),
});

export const panel = (panelType, ...content) => ({
  type: 'panel',
  attrs: { panelType },
  content: content.flat().filter(Boolean),
});

export const rule = () => ({ type: 'rule' });

const cell = (type, value) => ({
  type,
  attrs: {},
  content: [typeof value === 'object' && value?.type === 'paragraph' ? value : paragraph(...[].concat(value ?? ''))],
});

// rows: array of arrays of (string | inline node | inline node[]). First row is the header.
export const table = (rows) => ({
  type: 'table',
  attrs: { isNumberColumnEnabled: false, layout: 'default' },
  content: rows.map((row, i) => ({
    type: 'tableRow',
    content: row.map((value) => cell(i === 0 ? 'tableHeader' : 'tableCell', value)),
  })),
});
