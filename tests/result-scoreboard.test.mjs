import test from 'node:test';
import assert from 'node:assert/strict';
import { ResultScene } from '../renderer/js/scenes/ResultScene.js';

test('score registers once, two seconds after the count finishes', async () => {
  const previous = { document: globalThis.document, window: globalThis.window, performance: globalThis.performance };
  const elements = Object.fromEntries(['result-stats', 'result-correct', 'result-combo', 'result-scene', 'result-score', 'result-message', 'result-retry',
    'result-name-form', 'result-player-name',
    'result-name-submit']
    .map(id => [id, { hidden: true, textContent: '', value: '', disabled: false,
      style: {}, classList: { add() {}, remove() {} }, setAttribute() {},
      addEventListener() {}, removeEventListener() {}, focus() {} }]));
  const added = [];
  const named = [];
  const transitions = [];
  globalThis.document = { getElementById: id => elements[id] };
  globalThis.performance = { now: () => 0 };
  globalThis.window = new EventTarget();
  window.api = {
    getScores: async () => [],
    addScore: async value => { added.push(value); return { id: 'saved' }; },
    updateScoreName: async (id, name) => named.push({ id, name })
  };
  try {
    const context = { settings: { resultCountUpSec: 1.5 }, machine: { current: null, change: (...args) => transitions.push(args) } };
    const scene = new ResultScene(context);
    context.machine.current = scene;
    scene.enter({ score: 750, mode: 'mole', record: true });
    assert.equal(elements['result-name-submit'].disabled, false);
    assert.equal(elements['result-message'].textContent, '');
    scene.update(1500);
    scene.update(3499);
    assert.equal(added.length, 0);
    scene.update(3500);
    await Promise.resolve();
    assert.deepEqual(added, [{ score: 750, mode: 'mole' }]);
    assert.deepEqual(transitions, []);
    assert.equal(elements['result-name-submit'].disabled, false);
    assert.equal(elements['result-message'].textContent, '');
    scene.update(3600);
    assert.equal(added.length, 1);
    elements['result-player-name'].value = '  あおい  ';
    await scene.saveName();
    assert.deepEqual(named, [{ id: 'saved', name: 'あおい' }]);
    assert.deepEqual(transitions, [['SCOREBOARD', { latestId: 'saved', lockedMode: 'mole' }]]);
    scene.exit();
  } finally {
    globalThis.document = previous.document;
    globalThis.window = previous.window;
    globalThis.performance = previous.performance;
  }
});

test('staff can submit a name before the two-second score delay ends', async () => {
  const previous = { document: globalThis.document, window: globalThis.window, performance: globalThis.performance };
  const elements = Object.fromEntries(['result-stats', 'result-correct', 'result-combo', 'result-scene', 'result-score', 'result-message', 'result-retry',
    'result-name-form', 'result-player-name',
    'result-name-submit']
    .map(id => [id, { hidden: true, textContent: '', value: '', disabled: false,
      style: {}, classList: { add() {}, remove() {} }, setAttribute() {},
      addEventListener() {}, removeEventListener() {}, focus() {} }]));
  const calls = [];
  const transitions = [];
  globalThis.document = { getElementById: id => elements[id] };
  globalThis.performance = { now: () => 0 };
  globalThis.window = new EventTarget();
  window.api = {
    getScores: async () => [],
    addScore: async value => { calls.push(['score', value]); return { id: 'early' }; },
    updateScoreName: async (id, name) => { calls.push(['name', id, name]); }
  };
  try {
    const context = { settings: { resultCountUpSec: 1.5 }, machine: { current: null, change: (...args) => transitions.push(args) } };
    const scene = new ResultScene(context);
    context.machine.current = scene;
    scene.enter({ score: 1200, mode: 'fruit', record: true });
    elements['result-player-name'].value = 'みどり';
    await scene.saveName();
    assert.equal(elements['result-name-submit'].disabled, true);
    assert.deepEqual(calls, []);
    scene.update(1500);
    scene.update(3499);
    assert.deepEqual(calls, []);
    scene.update(3500);
    await new Promise(resolve => setImmediate(resolve));
    assert.deepEqual(calls, [['score', { score: 1200, mode: 'fruit' }], ['name', 'early', 'みどり']]);
    assert.deepEqual(transitions, [['SCOREBOARD', { latestId: 'early', lockedMode: 'fruit' }]]);
    scene.exit();
  } finally {
    globalThis.document = previous.document;
    globalThis.window = previous.window;
    globalThis.performance = previous.performance;
  }
});

for (const finishedAt of [48, 48.006]) {
  test(`cabinet skip survives a failed save when counting ends at ${finishedAt} ms`, async t => {
    const elements = new Map();
    globalThis.document = { getElementById(id) {
      if (!elements.has(id)) elements.set(id, Object.assign(new EventTarget(), {
        focus() {}, setAttribute() {}, classList: { add() {}, remove() {} }
      }));
      return elements.get(id);
    } };
    globalThis.window = new EventTarget();
    t.after(() => { delete globalThis.document; delete globalThis.window; });
    let attempts = 0;
    const changes = [];
    window.api = { async addScore() {
      if (++attempts === 1) throw new Error('Storage full');
      return { id: 'retry' };
    } };
    const machine = { change: (...args) => changes.push(args) };
    const scene = new ResultScene({ machine, settings: { resultCountUpSec: 0 } });
    machine.current = scene;
    scene.enter({ score: 300, mode: 'fish', record: true });
    const press = () => window.dispatchEvent(Object.assign(new Event('keydown'), { code: 'Numpad5' }));
    press();
    assert.equal(scene.nameButton.disabled, true);
    assert.equal(scene.pendingAction.type, 'skip');
    scene.update(finishedAt);
    scene.update(finishedAt + 1999);
    assert.equal(attempts, 0);
    scene.update(finishedAt + 2000);
    await Promise.resolve();
    assert.equal(attempts, 1);
    assert.equal(scene.retry.hidden, false);
    assert.deepEqual(changes, []);
    press();
    press();
    await Promise.resolve();
    assert.equal(attempts, 2);
    assert.deepEqual(changes, [['SCOREBOARD', { latestId: 'retry', lockedMode: 'fish' }]]);
    scene.exit();
  });
}
