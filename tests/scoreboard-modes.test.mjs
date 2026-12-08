import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { ScoreboardScene, scoresForMode } from '../renderer/js/scenes/ScoreboardScene.js';

test('scoreboard ranks each mode separately', () => {
  const entries = [
    { id: 'm1', mode: 'mole', score: 1000 },
    { id: 'f1', mode: 'fish', score: 4000 },
    { id: 'm2', mode: 'mole', score: 2000 },
    { id: 'r1', mode: 'fruit', score: 3000 },
    { id: 'm3', mode: 'mole', score: 2000 }
  ];
  assert.deepEqual(scoresForMode(entries, 'mole').map(entry => entry.id), ['m2', 'm3', 'm1']);
  assert.deepEqual(scoresForMode(entries, 'fruit').map(entry => entry.id), ['r1']);
  assert.deepEqual(scoresForMode(entries, 'fish').map(entry => entry.id), ['f1']);
  assert.deepEqual(scoresForMode(entries, 'mole').map(entry => entry.rank), [1, 1, 3]);
});

test('demo scores contain 50 valid entries for each mode', () => {
  const entries = JSON.parse(readFileSync(new URL('../docs/demo-scores.json', import.meta.url)));
  for (const mode of ['mole', 'fruit', 'fish']) {
    const scores = scoresForMode(entries, mode);
    assert.equal(scores.length, 50);
    assert(scores.every(entry => entry.score >= 1000 && entry.score <= 4000 && entry.score % 50 === 0));
  }
  assert.equal(new Set(entries.map(entry => entry.id)).size, 150);
});

test('mode switching is disabled on the post-play scoreboard', () => {
  const scene = Object.create(ScoreboardScene.prototype);
  scene.lockedMode = 'fruit';
  scene.selectedMode = 'fruit';
  scene.element = { scrollTop: 0 };
  scene.render = () => {};
  scene.selectMode('fish');
  assert.equal(scene.selectedMode, 'fruit');
  scene.lockedMode = null;
  scene.selectMode('fish');
  assert.equal(scene.selectedMode, 'fish');
});

test('a mode renders every score in one continuous list', () => {
  const previous = globalThis.document;
  const makeElement = () => ({
    children: [], classList: { add() {} },
    append(...children) { this.children.push(...children); },
    replaceChildren() { this.children = []; }
  });
  globalThis.document = { createElement: makeElement };
  try {
    const scene = Object.create(ScoreboardScene.prototype);
    scene.tabs = { querySelectorAll: () => [] };
    scene.list = makeElement();
    scene.loadingElement = { hidden: false };
    scene.message = { textContent: '' };
    scene.controls = { hidden: true };
    scene.loading = false;
    scene.loadError = '';
    scene.lockedMode = 'mole';
    scene.selectedMode = 'mole';
    scene.latestId = 'score-50';
    scene.entries = Array.from({ length: 50 }, (_, index) => ({
      id: `score-${index + 1}`, mode: 'mole', score: 2000 - index
    }));
    scene.render();
    assert.equal(scene.list.children.length, 50);
    assert.equal(scene.latestRow, scene.list.children[49]);
  } finally {
    globalThis.document = previous;
  }
});
