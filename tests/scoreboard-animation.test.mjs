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
  assert.equal(rankDuringEntrance([1, 2, 2, 4, 5], 0), 1);
  assert.equal(rankDuringEntrance([1, 2, 2, 4, 5], .5), 2);
  assert.equal(rankDuringEntrance([1, 2, 2, 4, 5], 1), 5);
});

test('the leaderboard scrolls continuously while the latest score flows into place', () => {
  const previous = {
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
  const rankSuffix = { textContent: 'th' };
  const flying = {
    classList: classes(), style: {}, setAttribute() {},
    querySelector(selector) { return selector.endsWith('small') ? rankSuffix : rankNumber; },
    getBoundingClientRect: () => ({ left: 100, top: 28 }),
    remove() { removed = true; }
  };
  const scene = Object.create(ScoreboardScene.prototype);
  scene.element = {
    scrollTop: 0, scrollHeight: 2000, clientHeight: 900,
    getBoundingClientRect: () => ({ top: 0, height: 900 })
  };
  const row = {
    classList: classes(), cloneNode: () => flying,
    getBoundingClientRect: () => ({ left: 100, top: 1500 - scene.element.scrollTop, height: 88 })
  };
  globalThis.document = { body: { append() {} } };
  globalThis.performance = { now: () => 0 };
  globalThis.requestAnimationFrame = callback => { frames.push(callback); return frames.length; };
  globalThis.cancelAnimationFrame = () => {};
  try {
    scene.reducedMotion = () => false;
    scene.list = { getBoundingClientRect: () => ({ left: 100, width: 600 }) };
    scene.latestRow = row;
    scene.entranceRanks = Array.from({ length: 10 }, (_, index) => index + 1);
    scene.entranceFrame = null;
    scene.startEntrance();
    assert.equal(rankNumber.textContent, '1');
    assert.equal(rankSuffix.textContent, 'st');
    assert(row.classList.contains('scoreboard-arriving'));
    clearTimeout(scene.entranceTimer);
    scene.slideIntoPlace(scene.entranceToken);
    frames.shift()(0);
    assert.equal(scene.element.scrollTop, 0);
    frames.shift()(850);
    assert(scene.element.scrollTop > 0 && scene.element.scrollTop < 1094);
    assert(!removed);
    frames.shift()(2000);
    assert(Number(rankNumber.textContent) > 1 && Number(rankNumber.textContent) < 10);
    frames.shift()(10000);
    assert.equal(scene.element.scrollTop, 1094);
    assert.equal(rankNumber.textContent, '10');
    assert.equal(rankSuffix.textContent, 'th');
    assert(removed);
    assert(row.classList.contains('scoreboard-emphasis'));
    assert(!row.classList.contains('scoreboard-arriving'));
  } finally {
    globalThis.document = previous.document;
    globalThis.performance = previous.performance;
    globalThis.requestAnimationFrame = previous.requestAnimationFrame;
    globalThis.cancelAnimationFrame = previous.cancelAnimationFrame;
  }
});
