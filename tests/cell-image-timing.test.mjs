import test from 'node:test';
import assert from 'node:assert/strict';
import { Cell } from '../renderer/js/game/Cell.js';

function createCell() {
  let finishDecode;
  const image = {
    hidden: true,
    style: {},
    decode: () => new Promise(resolve => { finishDecode = resolve; }),
    removeAttribute(name) { if (name === 'src') delete this.src; }
  };
  const path = { style: {} };
  const svg = { classList: { remove() {}, toggle() {} }, querySelector: () => path };
  const element = {
    dataset: { state: 'empty' },
    classList: { remove() {} },
    querySelector: selector => selector === 'img' ? image : svg,
    querySelectorAll: () => [],
    setAttribute() {}
  };
  return { cell: new Cell(0, element, { emit() {} }), image, element, decode: () => finishDecode() };
}

test('the image and its time bar appear only after decoding', async () => {
  const { cell, image, element, decode } = createCell();
  cell.spawn({ url: 'riddle.webp', isCorrect: true }, 5000);
  cell.update(performance.now());
  assert.equal(cell.state, 'LOADING');
  assert.equal(image.hidden, true);
  assert.equal(element.dataset.state, 'empty');
  assert.equal(cell.frame.running, false);

  decode();
  await Promise.resolve();
  assert.equal(cell.state, 'ACTIVE');
  assert.equal(image.hidden, false);
  assert.equal(element.dataset.state, 'active');
  assert.equal(cell.frame.running, true);
});

test('decoding cannot reveal an image after the cell is reset', async () => {
  const { cell, image, element, decode } = createCell();
  cell.spawn({ url: 'riddle.webp', isCorrect: true }, 5000);
  cell.reset();
  decode();
  await Promise.resolve();
  assert.equal(cell.state, 'EMPTY');
  assert.equal(image.hidden, true);
  assert.equal(element.dataset.state, 'empty');
  assert.equal(cell.frame.running, false);
});

test('an already decoded image appears without another loading wait', () => {
  const { cell, image, element } = createCell();
  image.complete = true;
  image.naturalWidth = 100;
  cell.spawn({ url: 'riddle.webp', isCorrect: true }, 5000);
  assert.equal(cell.state, 'ACTIVE');
  assert.equal(image.hidden, false);
  assert.equal(element.dataset.state, 'active');
  assert.equal(cell.frame.running, true);
});

function startFade(isCorrect) {
  const { cell, image } = createCell();
  const events = [];
  cell.bus.emit = name => events.push(name);
  image.complete = true;
  image.naturalWidth = 100;
  cell.spawn({ url: 'riddle.webp', isCorrect }, 5000);
  const now = cell.frame.startTime + 5000;
  cell.update(now);
  assert.equal(image.hidden, false);
  assert.equal(image.style.opacity, '1');
  return { cell, events, now };
}

for (const isCorrect of [true, false]) {
  test(`a fading riddle scores once during grace (correct=${isCorrect})`, () => {
    const { cell, events, now } = startFade(isCorrect);
    cell.update(now + 50);
    assert.equal(cell.image.style.opacity, '0.5');
    assert.equal(cell.hit(now + 50), true);
    cell.update(now + 75);
    assert.equal(cell.image.style.opacity, '0.25');
    assert.equal(cell.image.hidden, false);
    assert.equal(cell.hit(now + 99), false);
    cell.update(now + 100);
    assert.equal(cell.image.hidden, true);
    assert.deepEqual(events, [isCorrect ? 'riddle:hit' : 'riddle:miss']);
  });
}

test('grace ends at 100 ms even before the next update and preserves the clear time', () => {
  const { cell, events, now } = startFade(true);
  assert.equal(cell.hit(now + 100), false);
  cell.update(now + 101);
  assert.equal(cell.image.hidden, true);
  cell.update(now + 380);
  assert.equal(cell.image.style.opacity, '');
  assert.deepEqual(events, ['riddle:expired']);
  assert.equal(cell.state, 'EMPTY');
});

test('late rendering cannot extend the scheduled grace period', () => {
  for (const delay of [50, 100, 200]) {
    const { cell, image } = createCell();
    image.complete = true;
    image.naturalWidth = 100;
    cell.spawn({ url: 'riddle.webp', isCorrect: true }, 5000);
    const now = cell.frame.startTime + 5000 + delay;
    if (delay === 200) cell.update(now);
    assert.equal(cell.hit(now), delay < 100);
    assert.equal(cell.hit(now), false);
    assert.equal(image.hidden, delay >= 100);
  }
});
