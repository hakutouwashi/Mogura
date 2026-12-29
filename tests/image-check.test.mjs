import test from 'node:test';
import assert from 'node:assert/strict';
import { imageReport } from '../renderer/js/ui/ImageCheck.js';
import { preloadImages } from '../renderer/js/game/preloadImages.js';

test('image report retains failed filenames excluded from gameplay', async t => {
  t.mock.method(console, 'error', () => {});
  const good = { id: 'mole/もぐら.webp', url: 'a' };
  const bad = { id: 'fish/さかな.webp', url: 'b' };
  const manifest = { mole: [good], fish: [bad], fruit: [], other: [] };
  const result = await preloadImages(manifest, () => ({
    async decode() { if (this.src === bad.url) throw new Error('decode failed'); }
  }));
  assert.deepEqual(result.riddles.fish, []);
  const report = imageReport({ manifest, ...result });
  assert.equal(report.total, 2);
  assert.deepEqual(report.failed, [bad]);
  assert.deepEqual(report.groups.map(group => [group.label, group.loaded.length, group.total]), [
    ['もぐら', 1, 1], ['さかな', 0, 1], ['くだもの', 0, 0], ['その他', 0, 0]
  ]);
});

test('an empty image list has no successful loads', () => {
  const report = imageReport({ manifest: {}, preloadedImages: new Map() });
  assert.equal(report.total, 0);
  assert.deepEqual(report.failed, []);
  assert.equal(report.groups.length, 4);
});
