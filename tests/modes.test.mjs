import { readFileSync } from 'node:fs';
import test from 'node:test';
import assert from 'node:assert/strict';
import { RiddlePicker } from '../renderer/js/game/RiddlePicker.js';
import { TitleScene } from '../renderer/js/scenes/TitleScene.js';
import { MODES, RIDDLE_GROUPS } from '../renderer/js/core/Modes.js';

const images = Object.fromEntries(RIDDLE_GROUPS.map(group => [group, [{ id: `${group}/01.webp` }]]));

test('each mode marks only its own images as correct', () => {
  for (const { group } of MODES) {
    const picker = new RiddlePicker(images, group, 100, () => 0);
    assert.equal(picker.pick().id, `${group}/01.webp`);
    assert.equal(picker.pick().isCorrect, true);
    assert.deepEqual(
      picker.groups.incorrect.map(image => image.id).sort(),
      RIDDLE_GROUPS.filter(item => item !== group).map(item => `${item}/01.webp`).sort()
    );
    const wrong = new RiddlePicker(images, group, 0, () => 0).pick();
    assert.equal(wrong.isCorrect, false);
    assert.notEqual(wrong.id, `${group}/01.webp`);
  }
});

test('each image in a group is chosen once before that group repeats', () => {
  const items = Array.from({ length: 6 }, (_, index) => ({ id: `mole/${index}.webp` }));
  const picker = new RiddlePicker({ mole: items, other: [] }, 'mole', 100, () => 0.5);
  for (let round = 0; round < 2; round++) {
    const chosen = Array.from({ length: items.length }, () => picker.pick().id);
    assert.deepEqual(chosen.sort(), items.map(item => item.id).sort());
  }
});

test('title maps physical positions, demonstrates without selecting and starts once', t => {
  const timers = t.mock.timers;
  timers.enable({ apis: ['setTimeout'] });
  const elements = Object.fromEntries(
    ['title-scene', 'title-warning', 'target-name', 'previous-target-name', 'next-target-name',
      'start-button', 'previous-target', 'next-target', 'title-board']
      .map(id => [id, {
        hidden: true, disabled: false, textContent: '', listeners: {},
        setAttribute(name, value) { this[name] = value; },
        addEventListener(type, handler) { this.listeners[type] = handler; },
        removeEventListener(type) { delete this.listeners[type]; }
      }])
  );
  elements['title-board'].classList = { add() {}, remove() {} };
  const html = readFileSync(new URL('../renderer/index.html', import.meta.url), 'utf8');
  const cells = [...html.matchAll(/<button [^>]*data-title-action="(\w+)"/g)].map(([tag, titleAction]) => {
    const cell = elements[tag.match(/id="([^"]+)"/)?.[1]] ?? {};
    cell.dataset = { titleAction };
    cell.classList = new Set();
    cell.classList.remove = (...names) => names.forEach(name => cell.classList.delete(name));
    return cell;
  });
  assert.equal(cells.length, 9);
  elements['title-board'].querySelectorAll = () => cells;
  const previousDocument = globalThis.document;
  const previousWindow = globalThis.window;
  const keyListeners = {};
  globalThis.document = { getElementById: id => elements[id] };
  const motion = { matches: false, addEventListener() {}, removeEventListener() {} };
  globalThis.window = {
    matchMedia: () => motion,
    addEventListener(type, handler) { keyListeners[type] = handler; },
    removeEventListener(type) { delete keyListeners[type]; }
  };
  const changes = [];
  const context = {
    mode: 'mole',
    riddles: { mole: [...images.mole, { id: 'm2' }, { id: 'm3' }], fish: [], fruit: [{ id: 'f1' }, { id: 'f2' }], other: images.other },
    settings: { maxActive: 3 },
    machine: { change: scene => changes.push(scene) }
  };
  const scene = new TitleScene(context);
  const press = code => keyListeners.keydown({
    code, repeat: false, ctrlKey: false, shiftKey: false, altKey: false, metaKey: false,
    preventDefault() {}
  });
  try {
    scene.enter();
    assert.equal(elements['target-name'].textContent, 'もぐら');
    assert.equal(elements['previous-target-name'].textContent, 'くだもの');
    assert.equal(elements['next-target-name'].textContent, 'さかな');
    const tapped = () => cells.findIndex(cell => cell.classList.has('tapped'));
    const click = index => elements['title-board'].listeners.click({ target: { closest: () => cells[index] } });
    timers.tick(3000);
    assert.equal(tapped(), 3);
    timers.tick(800);
    assert.equal(tapped(), 5);
    timers.tick(800);
    assert.equal(tapped(), 7);
    assert.equal(context.mode, 'mole');
    assert.deepEqual(changes, []);
    for (const layout of ['keyboard', 'phone']) {
      context.settings.keyLayout = layout;
      const digits = layout === 'phone' ? '789456123' : '123456789';
      for (const prefix of ['Digit', 'Numpad']) {
        for (const index of [0, 1, 2, 4, 6, 8]) {
          press(prefix + digits[index]);
          assert.equal(tapped(), index);
          assert.equal(cells[7].classList.size, 0);
          timers.tick(400);
          assert.equal(context.mode, 'mole');
          assert.deepEqual(changes, []);
        }
        press(prefix + '6');
        assert.equal(context.mode, 'fish');
        assert.equal(cells[7]['aria-disabled'], 'true');
        click(7);
        timers.tick(3000);
        timers.tick(800);
        timers.tick(800);
        assert.equal(tapped(), -1);
        assert.deepEqual(changes, []);
        press(prefix + '4');
        assert.equal(context.mode, 'mole');
      }
    }
    click(3);
    assert.equal(context.mode, 'fruit');
    press('ArrowRight');
    assert.equal(context.mode, 'mole');
    press('Numpad2');
    assert.ok(cells[7].classList.has('tapped'));
    click(7);
    press('KeyZ');
    press('ArrowLeft');
    press('Space');
    timers.tick(399);
    assert.equal(context.mode, 'mole');
    assert.deepEqual(changes, []);
    timers.tick(1);
    assert.deepEqual(changes, ['PLAYING']);
    scene.exit();
    motion.matches = true;
    scene.enter();
    timers.tick(3000);
    assert.equal(tapped(), -1);
    press('Enter');
    assert.equal(tapped(), 7);
    scene.exit();
    timers.tick(400);
    assert.equal(tapped(), -1);
    assert.deepEqual(changes, ['PLAYING']);
  } finally {
    scene.exit();
    globalThis.document = previousDocument;
    globalThis.window = previousWindow;
  }
});

test('a previous image is preferable to a duplicate on the board', () => {
  const mole = ['A', 'B', 'C'].map(id => ({ id }));
  const picker = new RiddlePicker({ mole }, 'mole', 100, () => 0.99);
  picker.lastId = 'C';
  assert.equal(picker.pick(['A', 'B']).id, 'C');
  assert.equal(picker.pick(['A', 'B']).id, 'C');
});
