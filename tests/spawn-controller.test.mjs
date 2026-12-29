import { RiddlePicker } from '../renderer/js/game/RiddlePicker.js';
import { defaultSettings } from '../renderer/js/core/DefaultSettings.js';
import test from 'node:test';
import assert from 'node:assert/strict';
import { SpawnController } from '../renderer/js/game/SpawnController.js';

test('waits for the interval and cell cooldown when the board is empty', () => {
  const spawned = [];
  const cell = {
    index: 4,
    lastClearedAt: -Infinity,
    spawn(riddle) { spawned.push(riddle.id); }
  };
  const board = { active: [], empty: [cell] };
  const settings = {
    gameDurationSec: 60,
    spawnIntervalStartSec: 2,
    spawnIntervalMinSec: 2,
    maxActive: 3,
    moleRatioStartPercent: 60,
    moleRatioEndPercent: 60,
    riddleLifetimeSec: 5
  };
  const picker = { pick: () => ({ id: 'mole/one.webp', isCorrect: true }) };
  const spawner = new SpawnController(board, settings, picker, () => 0);

  spawner.start(0);
  spawner.update(500);
  assert.equal(spawned.length, 1);

  board.active = [{ riddle: { id: 'mole/one.webp' } }];
  board.empty = [];
  spawner.update(700);
  assert.equal(spawned.length, 1);

  board.active = [];
  board.empty = [cell];
  cell.lastClearedAt = 750;
  spawner.update(800);
  spawner.update(2500);
  assert.equal(spawned.length, 1);
  spawner.update(2750);
  assert.equal(spawned.length, 2);
});

test('uses the configured correct ratio after the opening', () => {
  const ratios = [];
  const cell = {
    index: 4,
    lastClearedAt: -Infinity,
    spawn() {}
  };
  const board = { active: [], empty: [cell] };
  const settings = {
    gameDurationSec: 60,
    spawnIntervalStartSec: 1,
    spawnIntervalMinSec: 0.3,
    maxActive: 6,
    moleRatioStartPercent: 60,
    moleRatioEndPercent: 60,
    riddleLifetimeSec: 5
  };
  const picker = {
    pick(_activeIds, ratio) {
      ratios.push(ratio);
      return { id: 'other/one.webp', isCorrect: false };
    }
  };
  const spawner = new SpawnController(board, settings, picker, () => 0);
  spawner.start(0);
  spawner.update(500);
  spawner.update(1500);
  spawner.update(2500);
  spawner.update(3500);
  spawner.update(4500);
  assert.deepEqual(ratios, [1, 1, 1, 0.6, 0.6]);
});

test('correct probability changes over the full game', () => {
  const board = { active: [], empty: [{ index: 4, lastClearedAt: -Infinity, spawn() {} }] };
  const ratios = [];
  const picker = { pick(_ids, ratio) { ratios.push(ratio); return {}; } };
  const spawner = new SpawnController(board, defaultSettings, picker);
  const duration = defaultSettings.gameDurationSec * 1000;
  spawner.start(1000);
  for (const elapsed of [500, 6800, 12500]) spawner.update(1000 + elapsed);
  spawner.update(1000 + duration / 4);
  spawner.update(1000 + duration / 2);
  spawner.update(1000 + duration);
  assert.deepEqual(ratios, [1, 1, 1, 0.7625, 0.725, 0.65]);
});

test('spawn interval reaches its minimum with ten seconds remaining and holds it', () => {
  const spawner = new SpawnController({}, defaultSettings, {});
  assert.equal(spawner.getIntervalMs(0), 7000);
  assert.equal(spawner.getIntervalMs(30000), 3550);
  assert.ok(spawner.getIntervalMs(59999) > 100);
  for (const elapsed of [60000, 65000, 70000]) {
    assert.equal(spawner.getIntervalMs(elapsed), 100);
  }
  const short = new SpawnController({}, { ...defaultSettings, gameDurationSec: 10 }, {});
  assert.equal(short.getIntervalMs(0), 100);
});

test('each game starts in the center and then uses random positions', () => {
  const spawned = [];
  const empty = Array.from({ length: 9 }, (_, index) => ({
    index, lastClearedAt: -Infinity, spawn() { spawned.push(index); }
  }));
  const picker = { pick: () => ({ id: 'one' }) };
  const spawner = new SpawnController({ active: [], empty }, defaultSettings, picker, () => 0);
  spawner.start(0);
  spawner.update(500);
  spawner.update(7500);
  spawner.start(10000);
  spawner.update(10500);
  assert.deepEqual(spawned, [4, 0, 4]);
});

test('three distinct correct riddles open every game even across a bag refill', () => {
  const mole = ['a', 'b', 'c'].map(id => ({ id }));
  const picker = new RiddlePicker({ mole, other: [{ id: 'wrong' }] }, 'mole', 0, () => 0.9);
  // Finish the previous game with only b left. The next refill draws a, b, c.
  picker.pick([], 1);
  picker.pick(['b'], 1);
  const spawned = [];
  const cell = { index: 4, lastClearedAt: -Infinity, spawn(riddle) { spawned.push(riddle); } };
  const settings = { ...defaultSettings, moleRatioStartPercent: 0, moleRatioEndPercent: 0 };
  const spawner = new SpawnController({ active: [], empty: [cell] }, settings, picker);
  for (const start of [0, 30000]) {
    spawned.length = 0;
    spawner.start(start);
    for (const elapsed of [500, 7500, 14500, 21500]) spawner.update(start + elapsed);
    assert.deepEqual(spawned.map(item => item.isCorrect), [true, true, true, false]);
    assert.deepEqual(spawned.slice(0, 3).map(item => item.id).sort(), ['a', 'b', 'c']);
  }
});
