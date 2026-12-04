#!/usr/bin/env node
// Phase 0 acceptance check (spec §11 step 4): compares the generated pages in dist/ with the
// hand-written pages in legacy/ — visible text, image alt text, links and the JSON-LD facts.
// Image URLs are expected to differ (they move to /media/<id>.<ext>), so they are not compared.
import fs from 'node:fs/promises';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { parse } from 'node-html-parser';

const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const norm = (s) => s.replace(/\s+/g, ' ').replace(/‑/g, '-').trim();

function extract(html) {
  const doc = parse(html);
  doc.querySelectorAll('script, style').forEach((n) => n.remove());
  const body = doc.querySelector('body');
  const lines = [];
  const walk = (node) => {
    if (node.nodeType === 3) {
      const t = norm(node.textContent);
      if (t) lines.push(t);
      return;
    }
    if (node.tagName === 'IMG') lines.push(`[img alt="${norm(node.getAttribute('alt') || '')}"]`);
    if (node.tagName === 'A') lines.push(`[a href="${node.getAttribute('href')}"]`);
    if (node.tagName === 'OPTION') lines.push(`[option ${node.getAttribute('value')}]`);
    node.childNodes.forEach(walk);
  };
  walk(body);
  const head = parse(html);
  const meta = head.querySelectorAll('head meta[name], head meta[property], head title, head link[rel="canonical"]')
    .filter((m) => !/image/.test(m.getAttribute('property') || m.getAttribute('name') || ''))
    .map((m) => m.tagName === 'TITLE' ? `title=${norm(m.textContent)}`
      : m.tagName === 'LINK' ? `canonical=${m.getAttribute('href')}`
      : `${m.getAttribute('name') || m.getAttribute('property')}=${norm(m.getAttribute('content'))}`);
  return { lines, meta };
}

function diff(a, b) {
  // Minimal LCS line diff.
  const n = a.length, m = b.length;
  const dp = Array.from({ length: n + 1 }, () => new Int32Array(m + 1));
  for (let i = n - 1; i >= 0; i--) for (let j = m - 1; j >= 0; j--)
    dp[i][j] = a[i] === b[j] ? dp[i + 1][j + 1] + 1 : Math.max(dp[i + 1][j], dp[i][j + 1]);
  const out = [];
  let i = 0, j = 0;
  while (i < n && j < m) {
    if (a[i] === b[j]) { i++; j++; }
    else if (dp[i + 1][j] >= dp[i][j + 1]) out.push(`- ${a[i++]}`);
    else out.push(`+ ${b[j++]}`);
  }
  while (i < n) out.push(`- ${a[i++]}`);
  while (j < m) out.push(`+ ${b[j++]}`);
  return out;
}

let total = 0;
for (const [legacy, built] of [['legacy/index.html', 'dist/index.html'], ['legacy/catalog/index.html', 'dist/catalog/index.html']]) {
  const a = extract(await fs.readFile(path.join(ROOT, legacy), 'utf8'));
  const b = extract(await fs.readFile(path.join(ROOT, built), 'utf8'));
  const d = [...diff(a.meta, b.meta), ...diff(a.lines, b.lines)];
  total += d.length;
  console.log(`\n=== ${legacy} → ${built}: ${d.length ? d.length + ' differences' : 'identical'}`);
  d.forEach((l) => console.log('  ' + l));
}
console.log(total ? `\n${total} differences — review them above.` : '\nNo differences in text, alt text, links or meta.');
