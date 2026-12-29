import { randomUUID } from 'node:crypto';
import { readFileSync, renameSync, writeFileSync } from 'node:fs';
import { RIDDLE_GROUPS } from '../renderer/js/core/Modes.js';
import { normalizePlayerName, UNREGISTERED_NAME } from '../renderer/js/core/PlayerName.js';

export class ScoreStore {
  constructor(filePath) { this.filePath = filePath; }

  load() {
    try {
      const entries = JSON.parse(readFileSync(this.filePath, 'utf8'));
      if (!Array.isArray(entries)) throw new Error('Invalid score history');
      return entries;
    } catch (error) {
      if (error.code === 'ENOENT') return [];
      throw error;
    }
  }

  add({ score, mode }) {
    if (!Number.isSafeInteger(score) || !RIDDLE_GROUPS.includes(mode) || mode === 'other') {
      throw new Error('Invalid score');
    }
    const entry = { id: randomUUID(), score, mode, name: UNREGISTERED_NAME, playedAt: new Date().toISOString() };
    const entries = [...this.load(), entry];
    this.write(entries);
    return entry;
  }

  updateName(id, value) {
    const name = normalizePlayerName(value);
    const entries = this.load();
    const entry = entries.find(item => item.id === id);
    if (!entry) throw new Error('Score not found');
    entry.name = name;
    this.write(entries);
    return entry;
  }

  write(entries) {
    const temporary = `${this.filePath}.tmp`;
    writeFileSync(temporary, `${JSON.stringify(entries, null, 2)}\n`, 'utf8');
    renameSync(temporary, this.filePath);
  }
}
