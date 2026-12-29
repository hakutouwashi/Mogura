import test from 'node:test';
import assert from 'node:assert/strict';
import { ScoreboardScene, entranceDuration, entranceProgress, rankDuringEntrance } from '../renderer/js/scenes/ScoreboardScene.js';

test('entrance timing grows with distance and eases gently at both ends', () => {
  assert(entranceDuration(2000, 300) > entranceDuration(200, 300));
  assert.equal(entranceProgress(0), 0);
  assert.equal(entranceProgress(1), 1);
  assert(entranceProgress(.1) < .01);
  assert(entranceProgress(.9) > .99);
});

test('the moving rank follows the visible list and reaches the final rank', () => {
  for (const ranks of [[1], [50], [1, 1, 3, 4, 4], [2, 3, 3]]) {
    let previous = ranks.at(-1);
    for (let step = 0; step <= 100; step++) {
      const rank = rankDuringEntrance(ranks, entranceProgress(step / 100));
      assert(rank <= previous);
      previous = rank;
    }
    assert.equal(previous, ranks[0]);
  }
  assert.equal(rankDuringEntrance([1, 2, 2, 4, 5], 0), 5);
  assert.equal(rankDuringEntrance([1, 2, 2, 4, 5], .5), 2);
  assert.equal(rankDuringEntrance([1, 2, 2, 4, 5], 1), 1);
});

test('the leaderboard scrolls continuously while the latest score flows into place', () => {
  const previous = {
    getComputedStyle: globalThis.getComputedStyle,
    document: globalThis.document, performance: globalThis.performance,
    requestAnimationFrame: globalThis.requestAnimationFrame,
    cancelAnimationFrame: globalThis.cancelAnimationFrame
  };
  const classes = () => {
    const values = new Set();
    return { add: value => values.add(value), remove: value => values.delete(value), contains: value => values.has(value) };
  };
  const frames = [];
  let removed = false;
  const rankNumber = { textContent: '10' };
  const rankSuffix = { textContent: 'st' };
  const flying = {
    classList: classes(), style: {}, setAttribute() {},
    querySelector(selector) { return selector.endsWith('small') ? rankSuffix : rankNumber; },
    getBoundingClientRect: () => ({ left: 100, top: 784 }),
    remove() { removed = true; }
  };
  const scene = Object.create(ScoreboardScene.prototype);
  scene.element = {
    scrollTop: 0, scrollHeight: 2000, clientHeight: 900,
    getBoundingClientRect: () => ({ top: 0, height: 900 })
  };
  const row = {
    nextElementSibling: { getBoundingClientRect: () => ({ top: 510 - scene.element.scrollTop }) },
    classList: classes(), cloneNode: () => flying,
    getBoundingClientRect: () => ({ left: 100, top: 412 - scene.element.scrollTop, height: 88 })
  };
  globalThis.getComputedStyle = () => ({ marginTop: '32px' });
  let shift = 0;
  globalThis.document = { body: { append() {} } };
  globalThis.performance = { now: () => 0 };
  globalThis.requestAnimationFrame = callback => { frames.push(callback); return frames.length; };
  globalThis.cancelAnimationFrame = () => {};
  try {
    scene.reducedMotion = () => false;
    scene.list = {
      style: {
        setProperty(name, value) { shift = parseFloat(value); },
        removeProperty() { shift = 0; }
      },
      getBoundingClientRect: () => ({ left: 100, width: 600 })
    };
    scene.latestRow = row;
    scene.entranceRanks = Array.from({ length: 10 }, (_, index) => index + 1);
    scene.entranceFrame = null;
    scene.startEntrance();
    assert.equal(rankNumber.textContent, '10');
    assert.equal(rankSuffix.textContent, 'th');
    assert(row.classList.contains('scoreboard-arriving'));
    clearTimeout(scene.entranceTimer);
    scene.slideIntoPlace(scene.entranceToken);
    frames.shift()(0);
    assert.equal(scene.element.scrollTop, 1100);
    frames.shift()(850);
    assert(scene.element.scrollTop > 6 && scene.element.scrollTop < 1100);
    assert(!removed);
    frames.shift()(2000);
    assert(Number(rankNumber.textContent) > 1 && Number(rankNumber.textContent) < 10);
    assert.equal(shift, -130);
    frames.shift()(entranceDuration(1094, 378) - 300);
    assert(Math.abs(shift + 65) < .01);
    frames.shift()(10000);
    assert.equal(shift, 0);
    assert.equal(scene.element.scrollTop, 6);
    assert.equal(rankNumber.textContent, '1');
    assert.equal(rankSuffix.textContent, 'st');
    assert(removed);
    assert(row.classList.contains('scoreboard-emphasis'));
    assert(!row.classList.contains('scoreboard-arriving'));
  } finally {
    globalThis.getComputedStyle = previous.getComputedStyle;
    globalThis.document = previous.document;
    globalThis.performance = previous.performance;
    globalThis.requestAnimationFrame = previous.requestAnimationFrame;
    globalThis.cancelAnimationFrame = previous.cancelAnimationFrame;
  }
});
