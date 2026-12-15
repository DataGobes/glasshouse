const fs = require('node:fs');
const { normalizeAnalysis } = require('./normalize-analysis');

const SUPPORTED_VERSIONS = new Set(['1']);

// Heuristic: detect legacy analysis JSON (no schemaVersion, but has the
// generate.js-shape signature). Such files are normalized rather than
// rejected.
function looksLikeAnalysisJson(parsed) {
  if (!parsed || !parsed.findings) return false;
  const trackers = parsed.findings.trackers;
  if (Array.isArray(trackers) && trackers.length > 0 && trackers[0].tier && trackers[0].domains !== undefined) return true;
  if (Array.isArray(parsed.findings.legalPages)) return true;
  return false;
}

function loadScan(filePath) {
  let raw;
  try {
    raw = fs.readFileSync(filePath, 'utf8');
  } catch (err) {
    throw new Error(`Cannot read scan at ${filePath}: ${err.message}`);
  }
  let parsed;
  try {
    parsed = JSON.parse(raw);
  } catch (err) {
    throw new Error(`Invalid JSON in ${filePath}: ${err.message}`);
  }
  if (!(parsed && parsed.meta && parsed.meta.schemaVersion) && looksLikeAnalysisJson(parsed)) {
    parsed = normalizeAnalysis(parsed);
  }
  const version = parsed && parsed.meta && parsed.meta.schemaVersion;
  if (!version) throw new Error(`Missing meta.schemaVersion in ${filePath}`);
  // The raw scanner output (scan.js: glasshouse-<domain>-<ts>.json) carries
  // schemaVersion too, but has per-variant captures and no `findings`. The
  // curator would read it as "0 findings" without a word. Point at the right file.
  if (!parsed.findings && parsed.variants && typeof parsed.variants === 'object') {
    throw new Error(
      `${filePath} is raw scanner output (it has "variants" and no "findings").\n` +
      'The complaint builder needs the analysis JSON written in Step 8 ' +
      '(privacy-analysis-<domain>.json), not glasshouse-<domain>-<timestamp>.json.'
    );
  }
  if (!SUPPORTED_VERSIONS.has(version)) {
    throw new Error(`Unsupported schemaVersion "${version}" (supported: ${[...SUPPORTED_VERSIONS].join(', ')})`);
  }
  // Where the scan was read from; render-evidence looks for screenshots next
  // to it. Non-enumerable so it never lands in evidence/scan.json.
  Object.defineProperty(parsed, 'sourceDir', { value: require('node:path').dirname(require('node:path').resolve(filePath)), enumerable: false });
  return parsed;
}

module.exports = { loadScan, SUPPORTED_VERSIONS };
