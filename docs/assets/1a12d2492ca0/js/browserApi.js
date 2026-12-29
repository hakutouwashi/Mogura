import { normalizeSettings } from './core/DefaultSettings.js';
import { RIDDLE_GROUPS } from './core/Modes.js';
import { normalizePlayerName, UNREGISTERED_NAME } from './core/PlayerName.js';

const settingsKey = 'mogura-settings';
const scoresKey = 'mogura-scores';

function createScoreId() {
  if (crypto.randomUUID) return crypto.randomUUID();
  const bytes = crypto.getRandomValues(new Uint8Array(16));
  return Array.from(bytes, byte => byte.toString(16).padStart(2, '0')).join('');
}

function browserSettings(value) {
  const local = ['localhost', '127.0.0.1', '[::1]'].includes(new URL(document.baseURI).hostname);
  return { ...normalizeSettings(value), showDemoScores:
    typeof value?.showDemoScores === 'boolean' ? value.showDemoScores : local };
}

async function loadJSON(path) {
  const response = await fetch(new URL(path, document.baseURI), { cache: 'no-store' });
  if (!response.ok) throw new Error(`${path} を読み込めませんでした (${response.status})`);
  return response.json();
}

window.api = {
  async getRiddles() {
    const manifest = await loadJSON('./riddles.json');
    return Object.fromEntries(RIDDLE_GROUPS.map(group => [
      group,
      (manifest[group] || []).map(name => ({
        id: `${group}/${name}`,
        url: new URL(`./riddles/${group}/${encodeURIComponent(name.normalize('NFC'))}`, document.baseURI).href
      }))
    ]));
  },
  async getSettings() {
    const defaults = await loadJSON('./settings.json');
    try {
      return browserSettings(JSON.parse(localStorage.getItem(settingsKey)) || defaults);
    } catch {
      return browserSettings(defaults);
    }
  },
  async saveSettings(value) {
    const settings = browserSettings(value);
    localStorage.setItem(settingsKey, JSON.stringify(settings));
    return settings;
  },
  async getScores() {
    const entries = JSON.parse(localStorage.getItem(scoresKey) || '[]');
    if (!Array.isArray(entries)) throw new Error('スコア記録を読み込めませんでした');
    return entries;
  },
  async addScore({ score, mode }) {
    if (!Number.isSafeInteger(score) || !RIDDLE_GROUPS.includes(mode) || mode === 'other') {
      throw new Error('Invalid score');
    }
    const entry = { id: createScoreId(), score, mode, name: UNREGISTERED_NAME, playedAt: new Date().toISOString() };
    localStorage.setItem(scoresKey, JSON.stringify([...await this.getScores(), entry]));
    return entry;
  },
  async updateScoreName(id, value) {
    const name = normalizePlayerName(value);
    const entries = await this.getScores();
    const entry = entries.find(item => item.id === id);
    if (!entry) throw new Error('スコアが見つかりません');
    entry.name = name;
    localStorage.setItem(scoresKey, JSON.stringify(entries));
    return entry;
  },
  quitApp() {}
};
