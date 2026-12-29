import test from 'node:test';
import assert from 'node:assert/strict';
import { mkdtempSync, readFileSync, rmSync } from 'node:fs';
import { tmpdir } from 'node:os';
import path from 'node:path';
import { ScoreStore } from '../main/scoreStore.js';

test('every finished play is persisted as a separate score entry', () => {
  const dir = mkdtempSync(path.join(tmpdir(), 'mogura-scores-'));
  try {
    const file = path.join(dir, 'scores.json');
    const store = new ScoreStore(file);
    assert.deepEqual(store.load(), []);
    const first = store.add({ score: 500, mode: 'mole' });
    const second = store.add({ score: 500, mode: 'fish' });
    assert.notEqual(first.id, second.id);
    assert.equal(first.name, '未登録');
    assert.equal(store.updateName(first.id, '  あおい  ').name, 'あおい');
    first.name = 'あおい';
    assert.deepEqual(store.load(), [first, second]);
    assert.deepEqual(JSON.parse(readFileSync(file, 'utf8')), [first, second]);
    assert.throws(() => store.add({ score: Infinity, mode: 'mole' }), /Invalid score/);
    assert.throws(() => store.updateName(second.id, ' '), /名前を入力/);
    assert.equal(store.load().length, 2);
  } finally {
    rmSync(dir, { recursive: true, force: true });
  }
});
