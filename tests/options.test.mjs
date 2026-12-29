import test from 'node:test';
import assert from 'node:assert/strict';
import { normalizeSettings } from '../renderer/js/core/DefaultSettings.js';
import { OptionsScene } from '../renderer/js/scenes/OptionsScene.js';

test('saving the form keeps cabinet layout and result timings', async t => {
  const original = globalThis.FormData;
  t.after(() => {
    globalThis.FormData = original;
    delete globalThis.window;
    delete globalThis.document;
  });
  globalThis.FormData = class extends Map {
    constructor() { super([['gameDurationSec', '45']]); }
  };
  const element = Object.assign(new EventTarget(), { elements: { namedItem: () => null } });
  globalThis.document = { getElementById: () => element };
  globalThis.window = new EventTarget();
  window.api = { saveSettings: normalizeSettings };
  const settings = normalizeSettings({ keyLayout: 'phone', resultCountUpSec: 3, resultAutoReturnSec: 20 });
  const context = { settings, machine: { change() {} } };
  const scene = Object.assign(Object.create(OptionsScene.prototype), { element, context });
  scene.enter();
  await scene.onSubmit(new Event('submit'));
  assert.deepEqual(context.settings, { ...settings, gameDurationSec: 45 });
  scene.exit();
});
