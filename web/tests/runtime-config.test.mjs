import test from 'node:test';
import assert from 'node:assert/strict';
import { mkdtemp, writeFile, mkdir, rm } from 'node:fs/promises';
import { spawnSync } from 'node:child_process';
import os from 'node:os';
import path from 'node:path';

const loader = new URL('../internal/runtime-config.mjs', import.meta.url).href;
const fields = ['MODEL_BASE_URL', 'MODEL_API_KEY', 'MODEL_NAME', 'MODEL_TIMEOUT_MS', 'PORT'];
function run(directory, overrides = {}) {
  const env = { ...process.env };
  for (const key of fields) delete env[key];
  return spawnSync(process.execPath, ['--input-type=module', '-e', `
    import { loadServerEnv } from ${JSON.stringify(loader)};
    loadServerEnv(process.argv[1]);
    console.log(JSON.stringify(Object.fromEntries(${JSON.stringify(fields)}.map(key => [key, process.env[key] ?? null]))));
  `, directory], { cwd: os.tmpdir(), env: { ...env, ...overrides }, encoding: 'utf8', windowsHide: true });
}
async function fixture(t) {
  const directory = await mkdtemp(path.join(os.tmpdir(), 'ujs-runtime-config-'));
  t.after(() => rm(directory, { recursive: true, force: true }));
  return directory;
}

test('direct launch loads the server configuration independently of the working directory', async t => {
  const directory = await fixture(t);
  await writeFile(path.join(directory, '.env'), 'MODEL_BASE_URL=https://model.example/v1\nMODEL_API_KEY="fixture-key"\nMODEL_NAME=fixture-model\nMODEL_TIMEOUT_MS=30000\nPORT=5173\n');
  const result = run(directory);
  assert.equal(result.status, 0, result.stderr);
  assert.deepEqual(JSON.parse(result.stdout), {
    MODEL_BASE_URL: 'https://model.example/v1', MODEL_API_KEY: 'fixture-key',
    MODEL_NAME: 'fixture-model', MODEL_TIMEOUT_MS: '30000', PORT: '5173',
  });
});

test('deployment settings and a custom preview port take precedence over the file', async t => {
  const directory = await fixture(t);
  await writeFile(path.join(directory, '.env'), 'MODEL_API_KEY=fixture-key\nMODEL_NAME=local-model\nPORT=5173\n');
  const result = run(directory, { MODEL_API_KEY: '', MODEL_NAME: 'deployment-model', PORT: '5180' });
  assert.equal(result.status, 0, result.stderr);
  const config = JSON.parse(result.stdout);
  assert.equal(config.MODEL_API_KEY, '');
  assert.equal(config.MODEL_NAME, 'deployment-model');
  assert.equal(config.PORT, '5180');
});

test('a missing optional configuration file still allows the application to start', async t => {
  const result = run(await fixture(t));
  assert.equal(result.status, 0, result.stderr);
  assert(Object.values(JSON.parse(result.stdout)).every(value => value === null));
});

test('configuration read failures are reported instead of silently treated as missing', async t => {
  const directory = await fixture(t);
  await mkdir(path.join(directory, '.env'));
  const result = run(directory);
  assert.notEqual(result.status, 0);
  assert.match(result.stderr, /loadServerEnv/);
});
