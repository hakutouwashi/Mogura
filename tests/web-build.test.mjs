import test from 'node:test';
import assert from 'node:assert/strict';
import { execFileSync } from 'node:child_process';
import { cpSync, mkdirSync, mkdtempSync, readFileSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';

test('web build writes NFC filenames and matching manifest entries', t => {
  const dir = mkdtempSync(join(tmpdir(), 'mogura-web-'));
  t.after(() => rmSync(dir, { recursive: true, force: true }));
  for (const file of ['tools/buildWeb.mjs', 'renderer', 'settings.json', 'package.json']) {
    cpSync(new URL('../' + file, import.meta.url), join(dir, file), { recursive: true });
  }
  for (const group of ['mole', 'fish', 'fruit', 'other']) {
    mkdirSync(join(dir, 'riddles', group), { recursive: true });
  }
  const name = 'もぐら.webp';
  writeFileSync(join(dir, 'riddles/mole', name.normalize('NFD')), 'test');
  execFileSync(process.execPath, ['tools/buildWeb.mjs'], { cwd: dir });
  const manifest = JSON.parse(readFileSync(join(dir, 'docs/riddles.json')));
  assert.deepEqual(manifest.mole, [name]);
  assert.equal(readFileSync(join(dir, 'docs/riddles/mole', name), 'utf8'), 'test');
});
