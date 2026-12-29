import test from 'node:test';
import assert from 'node:assert/strict';
import { mkdtempSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { SettingsStore } from '../main/settingsStore.js';
import { defaultSettings, normalizeSettings } from '../renderer/js/core/DefaultSettings.js';
import { EventBus } from '../renderer/js/core/EventBus.js';
import { GameScene } from '../renderer/js/scenes/GameScene.js';

test('Electron settings upgrade, clamp and persist bonus values', t => {
  const dir = mkdtempSync(join(tmpdir(), 'mogura-combo-'));
  t.after(() => rmSync(dir, { recursive: true }));
  const path = join(dir, 'settings.json');
  writeFileSync(path, '{"gameDurationSec":45}');
  const store = new SettingsStore(path);
  assert.deepEqual(store.load(), { ...defaultSettings, gameDurationSec: 45 });
  store.save({ comboBonusInterval: 2.8, comboBonusPoints: 350.2 });
  assert.deepEqual(new SettingsStore(path).load(), {
    ...defaultSettings, comboBonusInterval: 3, comboBonusPoints: 350
  });
  for (const [value, interval, points] of [[-1, 0, 0], [11000, 100, 10000]]) {
    const settings = normalizeSettings({ comboBonusInterval: value, comboBonusPoints: value });
    assert.equal(settings.comboBonusInterval, interval);
    assert.equal(settings.comboBonusPoints, points);
  }
});

test('game awards streak milestones, carries the total to results and resets on restart', t => {
  const bus = new EventBus();
  const element = { classList: { add() {}, remove() {} } };
  const combo = { hidden: true, classList: element.classList };
  globalThis.window = new EventTarget();
  globalThis.document = { getElementById: () => ({ ...element, hidden: true }) };
  t.after(() => { delete globalThis.window; delete globalThis.document; });
  let result;
  const scene = Object.assign(Object.create(GameScene.prototype), {
    element, combo, pickers: new Map(),
    context: { bus, mode: 'mole', riddles: {}, settings: defaultSettings,
      machine: { change(name, data) { result = data; scene.exit(); } } },
    board: { element: new EventTarget(), reset() {}, update() {}, setKeyLayout() {},
      cells: [{ hit() {}, showPoints() {} }] },
    scoreDisplay: { set() {}, react() {} }
  });
  const emit = name => bus.emit(name, { index: 0 });
  const hit = () => emit('riddle:hit');
  function start() {
    scene.enter();
    hit();
    assert.equal(scene.score.total, 0);
    scene.spawner.update = () => {};
    scene.update(scene.countdownAt + 3500);
  }
  start();
  for (let n = 1; n <= 10; n++) {
    hit();
    assert.equal(scene.score.total, n * 100 + Math.floor(n / 5) * 200);
    assert.equal(combo.hidden, false);
    assert.equal(combo.textContent, `${n} COMBO!` + (n % 5 === 0 ? ' +200' : ''));
    emit('cell:hit');
    emit('riddle:expired');
  }
  emit('game:timeup');
  hit();
  scene.update(scene.resultAt - 1);
  assert.equal(result, undefined);
  scene.update(scene.resultAt);
  assert.deepEqual(result, { score: 1400, mode: 'mole', record: true, correctCount: 10, maxCombo: 10 });
  assert.equal(combo.hidden, true);
  scene.context.settings = { ...defaultSettings, comboBonusInterval: 2, comboBonusPoints: 350, scoreHitOther: 0 };
  start();
  assert.equal(scene.streak, 0);
  hit();
  emit('riddle:miss');
  scene.update(scene.breakUntil);
  assert.equal(combo.hidden, true);
  hit();
  assert.equal(scene.score.total, 200);
  hit();
  assert.equal(scene.score.total, 650);
  assert.equal(combo.textContent, '2 COMBO! +350');
  scene.exit();
  for (const key of ['comboBonusPoints', 'comboBonusInterval']) {
    scene.context.settings = { ...defaultSettings, [key]: 0 };
    start();
    for (let i = 0; i < 5; i++) hit();
    assert.equal(scene.score.total, 500);
    assert.equal(combo.textContent, '5 COMBO!');
    scene.exit();
  }

  scene.context.preview = true;
  start();
  scene.board.cells[0].hit = hit;
  const clock = t.mock.method(performance, 'now', () => scene.timer.startTime + scene.timer.durationMs - 1);
  emit('cell:hit');
  assert.equal(scene.score.total, 100);
  clock.mock.mockImplementation(() => scene.timer.startTime + scene.timer.durationMs);
  emit('cell:hit');
  scene.update(scene.resultAt);
  assert.deepEqual(result, { score: 100, mode: 'mole', record: false, correctCount: 1, maxCombo: 1 });
  assert.equal(scene.score.total, 100);
});
