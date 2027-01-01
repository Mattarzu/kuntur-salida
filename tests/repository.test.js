import assert from 'node:assert/strict';
import { execFileSync } from 'node:child_process';
import { lstatSync, readFileSync } from 'node:fs';
import { test } from 'node:test';

function files(...options) {
  const names = execFileSync('git', ['ls-files', '-z', ...options], { encoding: 'utf8' });
  return names.split('\0').filter(name => name && lstatSync(name, { throwIfNoEntry: false })?.isFile());
}

// Report paths only. Never print a matching line, even on failure.
function secretRisk(name, text) {
  return /(?:^|\/)(?:\.env|\.dev\.vars)(?:\.|$)|\.(?:pem|key|p12|pfx)$/i.test(name)
    || /AIza[A-Za-z0-9_-]{35}/.test(text)
    || /-----BEGIN (?:[A-Z0-9 ]+ )?PRIVATE KEY-----/.test(text)
    || /(?:gh[pousr]_|github_pat_|sk-(?:proj-)?)[\w-]{20,}/.test(text)
    || /\b(?:[\w-]*api[_-]?key|access[_-]?token|client[_-]?secret|password|private[_-]?key)["']?\s*[:=]\s*["'`][^"'\s`$]{8,}["'`]/i.test(text)
    || /^\s*[\w-]*(?:API_KEY|TOKEN|PASSWORD|SECRET)\s*[:=]\s*[\w+\/-]{8,}=*\s*$/m.test(text);
}

const prohibitedWords = new Set([
  'insulin', 'insulina', 'insulinas', 'dosis', 'dose', 'doses', 'dosage', 'dosages',
  'diagnostico', 'diagnosticos', 'diagnostica', 'diagnosticas', 'diagnosis', 'diagnoses',
  'medication', 'medications', 'medicamento', 'medicamentos', 'tratamiento', 'tratamientos',
  'treatment', 'treatments', 'clinical', 'clinico', 'clinica', 'medical', 'medico', 'medica',
  'salud', 'health', 'healthcheck', 'healthchecks',
]);

// The UI rejects these terms. Limit exceptions to its filter, instruction and
// negative examples so new user-facing text in the same files is still checked.
function withoutFilterExamples(text, name) {
  switch (name) {
    case 'apps/salida/js/content.js':
      return text.replace(/\b(?:healthTerms|hasHealthContent)\b/g, ' ')
        .replace(/^[ \t]*\/\\b[^/\n]+\/,$/gm, ' ');
    case 'apps/salida/js/model.js':
      return text.replace(/\bhasHealthContent\b/g, ' ')
        .replace('"No incluyas contenido médico ni consejos de salud en ningún campo."', ' ');
    case 'apps/salida/PROGRESO.md':
      return text.replace('para distinguir expresiones de salud, clima y terreno.', ' ');
    case 'apps/salida/browser-check.cjs':
    case 'apps/salida/runtime.test.js':
      for (const sample of [
        '{ summary: "Diagnóstico médico de prueba 2027-01-01. Esguince." }',
        '{ reasons: ["Niebla", "Riesgo para la SALUD"] }',
        '{ reasons: ["Niebla", "SALUD"] }',
        '{ readAloud: "Mental health advice" }',
        '{ reasons: ["Depresión del terreno y depresión clínica"] }',
        'médico|diagnóstico|esguince|salud|hipotermia',
      ]) text = text.replace(sample, ' ');
      return text;
    default:
      return text;
  }
}

const checkLabel = /^(?:(?:proxy|server|worker|api) )?health[ -]?checks?$/i;

function prohibited(text, name = '') {
  let source = withoutFilterExamples(text, name);
  if (/\.(?:[cm]?js|json)$/i.test(name)) {
    source = source.replace(/(["'`])([^"'\n`]*)\1/g, literal =>
      checkLabel.test(literal.slice(1, -1).trim()) ? ' ' : literal);
  } else if (/\.md$/i.test(name)) {
    source = source.replace(/^#{1,6}[ \t]+(.+)$/gm, '\n\n$1\n\n');
  }
  // Keep attributes in the scan. A line wrap or inline tag cannot start a new paragraph.
  const blockTag = /(<\/?(?:p|div|section|article|h[1-6]|li|td|th|header|footer|main|aside|blockquote|pre)\b[^>]*>)/i;
  const blocks = blockTag.test(source) || /\.html?$/i.test(name)
    ? source.split(blockTag)
    : source.split(/\r?\n[ \t]*\r?\n/);
  return blocks.some(block => {
    const normalized = block.trim().replace(/\s+/g, ' ');
    return !checkLabel.test(normalized) && prohibitedWordsIn(normalized);
  });
}

function prohibitedWordsIn(text) {
  const folded = text.normalize('NFD').replace(/\p{M}/gu, '')
    .replace(/(^|[\s"'`(=]|https?:\/\/[^/\s]+)(?:\/api\/v1)?\/health(?=$|[\s"'`?#),;]|\.(?:\s|$))/g, '$1 ')
    .replace(/\bhealth(?=\s*\(\s*\)|\s*:\s*\([^()\n]*\)\s*=>)/g, ' ');
  for (const word of folded.match(/[a-z]+/gi) ?? []) {
    if (prohibitedWords.has(word.toLowerCase())) return true;
    const parts = word.split(/(?<=[a-z])(?=[A-Z])/);
    if (parts.some(part => prohibitedWords.has(part.toLowerCase()))) return true;
  }
  return false;
}

test('Repository guards detect representative inputs without credential fixtures', () => {
  assert.ok(secretRisk('page.html', 'AI' + 'za' + 'x'.repeat(35)));
  assert.ok(secretRisk('config.json', JSON.stringify({ apiKey: 'x'.repeat(16) })));
  assert.ok(secretRisk('config', 'GEMINI_API_KEY=' + 'x'.repeat(16)));
  assert.ok(secretRisk('config', '-----BEGIN ' + 'RSA PRIVATE KEY-----'));
  assert.ok(secretRisk('nested/file.key', ''));
  assert.ok(!secretRisk('worker.js', 'const apiKey = env.GEMINI_API_KEY'));
  for (const word of ['insulin', 'Insulina', 'DOSIS', 'diagnóstico', 'diagnosis']) {
    assert.ok(prohibited(word));
  }
  assert.ok(!prohibited('Accessible trail guide, altitude and wind speed'));
});

test('Terminology checks cover whole words before splitting camelCase identifiers', () => {
  for (const source of ['DiAgNóStIcO', 'DoSis', 'Do\u0301SiS', 'trailDiagnosis', 'dosisTotal']) {
    assert.equal(prohibited(source), true, source);
  }
});

test('Technical health checks do not hide clinical wording', () => {
  for (const source of [
    'GET /api/v1/health', 'request("/health", signal)', 'router.health()', '`health()`',
    'health: ({ signal } = {}) => request("/health", undefined, signal)',
    'Health check', 'health-checks', 'healthCheck', 'Proxy health check',
    'GET https://proxy.example/api/v1/health.',
  ]) assert.equal(prohibited(source), false, source);
  for (const source of [
    'health', 'mental health', 'healthAdvice', 'health: "poor"', 'patient/health', '/health-care',
    'GET /api/v1/healthAdvice', 'health() and health data', 'health check: diagnóstico',
    'mental health check', 'Mental HEALTH-CHECKS', 'mental healthCheck', 'patient health check',
    'mental healthcheck', 'mentalHealthCheck', 'Proxy health check\nDoSis',
    '/health and medical treatment', 'https://medical.example/health', 'salud',
  ]) assert.equal(prohibited(source), true, source);
});

test('A check label must stand alone in its text block', () => {
  for (const source of [
    '<p>mental health check</p>', '<p>mental\nhealth check\n</p>',
    '<p class="note">mental\r\n\tHEALTH  check\r\n</p>',
    '<p>mental\n\nhealth check\n</p>', '<div>\nhealth check\nfor patients</div>',
    '<p>mental <em>health check</em></p>', '<p>mental\nhealthCheck\n</p>',
  ]) assert.equal(prohibited(source, 'page.html'), true, source);
  for (const [source, name] of [
    ['<p>Network</p><p>\nhealth check\n</p>', 'page.html'],
    ['<h2>Proxy\nhealth check</h2>', 'page.html'],
    ['const label = "health check";', 'router.js'],
    ['{"label":"health check"}', 'router.json'],
    ['## Proxy health check\nGET /api/v1/health', 'README.md'],
    ['# Router\nhealth check\n', 'README.md'],
    ['Network\n\nhealth check\n\nGET /health', 'README.md'],
  ]) assert.equal(prohibited(source, name), false, source);
  assert.ok(prohibited('mental\nhealth check\n', 'README.md'));
  assert.ok(prohibited('## Mental health check', 'README.md'));
  assert.ok(prohibited('{"label":"mental health check"}', 'router.json'));
  assert.ok(prohibited('const label = "health check"; show("DoSis");', 'router.js'));
});

test('Technical uses in the Salida content filter do not exempt other text', () => {
  for (const [name, source] of [
    ['js/content.js', 'const healthTerms = [\n  /\\b(?:salud|health)\\b/,\n];'],
    ['js/model.js', 'if (prose.some(hasHealthContent)) throw Error();'],
    ['runtime.test.js', '{ readAloud: "Mental health advice" }'],
    ['browser-check.cjs', '{ reasons: ["Niebla", "SALUD"] }'],
    ['PROGRESO.md', 'para distinguir expresiones de salud, clima y terreno.'],
  ]) {
    const path = 'apps/salida/' + name;
    assert.equal(prohibited(source, path), false, name);
    assert.equal(prohibited(source + '\n<p>mental\nhealth check\n</p>', path), true, name);
    assert.equal(prohibited(source + '\nDoSis', path), true, name);
    assert.equal(prohibited('show("Mental health advice")', path), true, name);
  }
});

test('Tracked files contain no credential files or embedded keys', () => {
  const tracked = files();
  assert.ok(tracked.length > 0);
  const findings = tracked.filter(name => secretRisk(name, readFileSync(name, 'utf8')));
  assert.deepEqual(findings, [], 'Review possible secrets in ' + findings.join(', '));
});

test('App and package files contain no prohibited terminology', (t) => {
  const sources = files('--cached', '--others', '--exclude-standard', '--', 'apps', 'packages');
  if (!sources.length) return t.skip('No files under apps/ or packages/ yet');
  const findings = sources.filter(name => prohibited(readFileSync(name, 'utf8'), name));
  assert.deepEqual(findings, [], 'Review wording in ' + findings.join(', '));
});
