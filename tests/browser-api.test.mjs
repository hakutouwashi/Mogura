import test from 'node:test';
import assert from 'node:assert/strict';

test('browser riddle URLs use the Unicode form served by GitHub Pages', async () => {
  const previous = {
    window: globalThis.window,
    document: globalThis.document,
    fetch: globalThis.fetch,
    localStorage: Object.getOwnPropertyDescriptor(globalThis, 'localStorage')
  };
  const name = 'あなご_本_v1.webp';
  globalThis.window = {};
  globalThis.document = { baseURI: 'https://example.com/Mogura/' };
  const storage = new Map();
  globalThis.localStorage = {
    getItem: key => storage.get(key) ?? null,
    setItem: (key, value) => storage.set(key, value)
  };
  globalThis.fetch = async () => ({
    ok: true,
    json: async () => ({ mole: [], fish: [name], fruit: [], other: [] })
  });
  try {
    await import('../renderer/js/browserApi.js');
    const riddles = await window.api.getRiddles();
    assert.equal(riddles.fish[0].id, `fish/${name}`);
    assert.equal(riddles.fish[0].url,
      `https://example.com/Mogura/riddles/fish/${encodeURIComponent(name.normalize('NFC'))}`);
    await window.api.addScore({ score: 100, mode: 'mole' });
    await window.api.addScore({ score: 100, mode: 'fish' });
    const scores = await window.api.getScores();
    assert.equal(scores.length, 2);
    assert.notEqual(scores[0].id, scores[1].id);
    assert.deepEqual(scores.map(entry => entry.mode), ['mole', 'fish']);
    assert.equal(scores[0].name, '未登録');
    await window.api.updateScoreName(scores[0].id, '  さくら  ');
    assert.equal((await window.api.getScores())[0].name, 'さくら');
  } finally {
    globalThis.window = previous.window;
    globalThis.document = previous.document;
    globalThis.fetch = previous.fetch;
    if (previous.localStorage) Object.defineProperty(globalThis, 'localStorage', previous.localStorage);
    else delete globalThis.localStorage;
  }
});
