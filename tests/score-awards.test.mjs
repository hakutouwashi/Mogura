import test from 'node:test';
import assert from 'node:assert/strict';
import { loadScores } from '../renderer/js/core/Scores.js';
import { scoresForMode, ScoreboardScene } from '../renderer/js/scenes/ScoreboardScene.js';

test('nonzero podium scores celebrate once, only outright winners get the stamp, medals follow the final rank', t => {
  const previous = globalThis.document;
  t.after(() => { globalThis.document = previous; });
  const element = () => {
    const classes = new Set();
    return { classes, classList: { add: c => classes.add(c), remove: c => classes.delete(c) }, append() {}, replaceChildren() {} };
  };
  globalThis.document = { createElement: element };
  for (const [score, rank, wins] of [[400, 1, true], [300, 1, false], [250, 2, false], [150, 3, false], [50, 4, false], [0, 1, false]]) {
    const scene = Object.create(ScoreboardScene.prototype);
    const entries = (score ? [300, 200, 100] : [-10]).map(score => ({ mode: 'fish', score }));
    Object.assign(scene, { selectedMode: 'fish', lockedMode: 'fish', latestId: 'me',
      entries: [...entries, { mode: 'fish', score, id: 'me' }], list: element(),
      tabs: { querySelectorAll: () => [] }, loadingElement: {}, message: {} });
    let celebrations = 0;
    scene.celebrate = () => celebrations++;
    scene.render();
    assert.equal(celebrations, 0);
    scene.finishEntrance();
    scene.finishEntrance();
    assert.equal(celebrations, Number(rank <= 3 && score !== 0));
    assert.equal(scene.newRecord, wins);
    assert.equal(scene.latestRow.classes.has(`scoreboard-place-${rank}`), rank <= 3);
  }
});

test('mode scores honor demo visibility and remove saved copies', async t => {
  const modes = ['mole', 'fruit', 'fish'];
  const samples = modes.map((mode, i) => ({ mode, id: 'demo-score-' + i, score: 100 + i }));
  const saved = modes.map((mode, i) => ({ mode, score: i }));
  const previous = globalThis.window;
  t.after(() => { globalThis.window = previous; });
  globalThis.window = { api: { getScores: async () => [...samples, ...saved] } };
  t.mock.method(globalThis, 'fetch', async () => ({ ok: true, json: async () => samples }));
  const modeScores = async (settings, mode) => scoresForMode(await loadScores(settings), mode).map(entry => entry.score);
  for (const [i, mode] of modes.entries()) {
    assert.deepEqual(await modeScores({ showDemoScores: false }, mode), [i]);
    assert.deepEqual(await modeScores({ showDemoScores: true }, mode), [100 + i, i]);
  }
});
