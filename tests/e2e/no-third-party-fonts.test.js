// Regression guard: the generated deck must not make third-party requests by
// default. It used to @import Inter / JetBrains Mono from Google Fonts, which
// sends the reader's IP address to Google the moment the audit is opened —
// the very thing references/trackers.md flags on scanned sites. Web fonts are
// now opt-in via `generate.js --web-fonts`.
const { test } = require('node:test');
const assert = require('node:assert/strict');
const { spawnSync } = require('node:child_process');
const fs = require('node:fs');
const os = require('node:os');
const path = require('node:path');

const GENERATE = path.join(__dirname, '..', '..', 'scripts', 'generate.js');

const analysis = {
  meta: { domain: 'example.test', scanDate: '2026-06-23', episode: 1, overallScore: 5.0, theme: 'corporate' },
  scores: { consent: { score: 5.0 } },
  findings: {},
  slides: { include: ['title'] },
};

function generate(extraArgs = []) {
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'no-3p-fonts-'));
  const fixture = path.join(dir, 'analysis.json');
  fs.writeFileSync(fixture, JSON.stringify(analysis));
  const res = spawnSync('node', [GENERATE, fixture, '--output-dir', dir, ...extraArgs], { encoding: 'utf8' });
  assert.equal(res.status, 0, `generate.js failed: ${res.stderr}`);
  const htmlFile = fs.readdirSync(dir).find(f => f.endsWith('.html'));
  assert.ok(htmlFile, 'generate.js should write an .html file');
  return fs.readFileSync(path.join(dir, htmlFile), 'utf8');
}

test('default output loads no fonts from a third party', () => {
  const html = generate();
  assert.doesNotMatch(html, /fonts\.googleapis\.com|fonts\.gstatic\.com/, 'no Google Fonts host in the deck');
  assert.doesNotMatch(html, /@import\s+url\(/, 'no CSS @import at all');
  assert.match(html, /--font-display:[^;]*system-ui/, 'display stack falls back to system-ui');
  assert.match(html, /--font-mono:[^;]*monospace/, 'mono stack falls back to monospace');
});

test('--web-fonts opts in to the Google Fonts import', () => {
  const html = generate(['--web-fonts']);
  assert.match(html, /@import url\('https:\/\/fonts\.googleapis\.com\/css2\?family=Inter/, 'import present when asked for');
});
