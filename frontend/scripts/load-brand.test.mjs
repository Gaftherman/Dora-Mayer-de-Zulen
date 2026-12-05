// Ejecutar: node --test scripts/load-brand.test.mjs
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { test } from 'node:test';
import { dirname, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';
import { checkUrl, unwrap, validateBrand } from './load-brand.mjs';

const here = dirname(fileURLToPath(import.meta.url));
const repoConfig = () => JSON.parse(readFileSync(resolve(here, '../src/app/config/brand.config.json'), 'utf8'));

test('la configuración del repositorio es válida', () => {
  const result = validateBrand(repoConfig());
  assert.equal(result.ok, true, result.errors.join('; '));
});

test('rechaza color, campo desconocido y URL peligrosa', () => {
  const bad = repoConfig();
  bad.palette.navy = 'azul';
  bad.injected = 'x';
  bad.contact.facebookUrl = 'javascript:alert(1)';
  const result = validateBrand(bad);
  assert.equal(result.ok, false);
  const joined = result.errors.join(' | ');
  assert.match(joined, /palette\.navy/);
  assert.match(joined, /injected/);
  assert.match(joined, /facebookUrl/);
});

test('GA vacío o con formato G-…; otro formato falla', () => {
  const ok = repoConfig();
  ok.analytics.gaMeasurementId = 'G-ABC123XYZ9';
  assert.equal(validateBrand(ok).ok, true);
  ok.analytics.gaMeasurementId = 'UA-1';
  assert.equal(validateBrand(ok).ok, false);
});

test('unwrap acepta el envoltorio público y la config directa', () => {
  const config = repoConfig();
  assert.deepEqual(unwrap({ version: 7, publishedAt: 'x', config }), { version: '7', config });
  assert.equal(unwrap(config).version, 'local');
});

test('solo https o http://localhost', () => {
  assert.doesNotThrow(() => checkUrl('https://api.colegio.example/api/public/school-brand'));
  assert.doesNotThrow(() => checkUrl('http://localhost:8080/api/public/school-brand'));
  assert.throws(() => checkUrl('http://evil.example/x'));
  assert.throws(() => checkUrl('no-es-url'));
});
