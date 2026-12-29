import test from 'node:test';
import assert from 'node:assert/strict';
import { ScoreboardScene } from '../renderer/js/scenes/ScoreboardScene.js';

test('the scoreboard works with the cabinet number keys', () => {
  const previous = { document: globalThis.document, window: globalThis.window, performance: globalThis.performance };
  const ids = ['scoreboard-close', 'scoreboard-scene', 'scoreboard-tabs', 'scoreboard-list',
    'scoreboard-loading', 'scoreboard-message'];
  const elements = Object.fromEntries(ids.map(id => [id, {
    hidden: false, listeners: {}, textContent: '', clientHeight: 900,
    addEventListener(type, handler) { this.listeners[type] = handler; },
    removeEventListener(type) { delete this.listeners[type]; },
    querySelector() { return null; },
    scrollBy(options) { this.lastScroll = options; }
  }]));
  const listeners = {};
  globalThis.document = { getElementById: id => elements[id] };
  globalThis.window = {
    addEventListener(type, handler) { listeners[type] = handler; },
    removeEventListener(type) { delete listeners[type]; }
  };
  globalThis.performance = { now: () => 0 };
  const changes = [];
  try {
    const scene = new ScoreboardScene({ mode: 'mole', machine: { change: name => changes.push(name) } });
    scene.render = () => {};
    scene.load = () => {};
    const press = code => listeners.keydown({ code, repeat: false, ctrlKey: false, altKey: false,
      metaKey: false, shiftKey: false, preventDefault() {} });
    scene.enter({ latestId: 'last', lockedMode: 'mole' });
    scene.entries = Array.from({ length: 10 }, (_, index) => ({
      id: index === 9 ? 'last' : String(index), mode: 'mole', score: 1000 - index
    }));
    assert.equal(elements['scoreboard-tabs'].hidden, true);
    scene.loading = false;
    let jumped = false;
    scene.latestRow = { classList: { remove() {}, add() {} }, scrollIntoView() { jumped = true; }, focus() {} };
    press('Digit6');
    assert(elements['scoreboard-scene'].lastScroll.top > 0);
    press('Numpad9');
    assert(jumped);
    scene.context.settings = { keyLayout: 'phone' };
    press('Digit8');
    assert(elements['scoreboard-scene'].lastScroll.top < 0);
    press('Numpad2');
    assert(elements['scoreboard-scene'].lastScroll.top > 0);
    scene.context.settings.keyLayout = 'keyboard';
    press('Digit1');
    assert.equal(scene.selectedMode, 'mole');
    press('Digit5');
    press('Numpad7');
    assert.deepEqual(changes, ['TITLE', 'TITLE']);
    scene.exit();

    scene.enter();
    assert.equal(elements['scoreboard-tabs'].hidden, false);
    press('Numpad2');
    assert.equal(scene.selectedMode, 'fruit');
    press('Digit5');
    assert.equal(changes.at(-1), 'TITLE');
    scene.exit();
  } finally {
    globalThis.document = previous.document;
    globalThis.window = previous.window;
    globalThis.performance = previous.performance;
  }
});
