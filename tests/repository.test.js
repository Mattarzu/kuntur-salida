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
  'salud', 'health',
]);

function prohibited(text) {
  const folded = text.normalize('NFD').replace(/\p{M}/gu, '')
    .replaceAll('/api/v1/health', '').replace(/([a-z])([A-Z])/g, '$1 $2');
  return folded.toLowerCase().split(/[^a-z]+/).some(word => prohibitedWords.has(word));
}

test('Repository guards detect representative inputs without credential fixtures', () => {
  assert.ok(secretRisk('page.html', 'AI' + 'za' + 'x'.repeat(35)));
  assert.ok(secretRisk('config.json', JSON.stringify({ apiKey: 'x'.repeat(16) })));
  assert.ok(secretRisk('config', 'GEMINI_API_KEY=' + 'x'.repeat(16)));
  assert.ok(secretRisk('config', '-----BEGIN ' + 'RSA PRIVATE KEY-----'));
  assert.ok(secretRisk('nested/file.key', ''));
  assert.ok(!secretRisk('worker.js', 'const apiKey = env.GEMINI_API_KEY'));
  assert.ok(!prohibited('GET /api/v1/health'));
  for (const word of ['insulin', 'Insulina', 'DOSIS', 'diagnóstico', 'diagnosis']) {
    assert.ok(prohibited(word));
  }
  assert.ok(!prohibited('Accessible trail guide, altitude and wind speed'));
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
  const findings = sources.filter(name => prohibited(readFileSync(name, 'utf8')));
  assert.deepEqual(findings, [], 'Review wording in ' + findings.join(', '));
});
