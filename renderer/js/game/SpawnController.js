import { OPENING_RIDDLE_COUNT } from '../core/Modes.js';

const CENTER_CELL_INDEX = 4;
const FINAL_INTERVAL_DURATION_MS = 10_000;

export class SpawnController {
  constructor(board, settings, picker, random = Math.random, easing = t => t) {
    Object.assign(this, { board, settings, picker, random, easing });
    this.durationMs = settings.gameDurationSec * 1000;
    this.lastCell = -1;
  }
  start(now) {
    this.startTime = now;
    this.lastSpawn = now - this.settings.spawnIntervalStartSec * 1000 + 500;
    this.lastCell = -1;
    this.openingIds = [];
  }
  getIntervalMs(elapsedMs) {
    const { spawnIntervalStartSec, spawnIntervalMinSec } = this.settings;
    const rampMs = this.durationMs - FINAL_INTERVAL_DURATION_MS;
    if (elapsedMs >= rampMs) return spawnIntervalMinSec * 1000;
    const progress = this.easing(Math.max(0, elapsedMs / rampMs));
    return (spawnIntervalStartSec + (spawnIntervalMinSec - spawnIntervalStartSec) * progress) * 1000;
  }
  update(now) {
    const elapsedMs = now - this.startTime;
    const intervalMs = this.getIntervalMs(elapsedMs);
    if (now - this.lastSpawn < intervalMs) return;
    const active = this.board.active;
    if (active.length >= this.settings.maxActive) return;
    let empty = this.board.empty;
    const available = empty.filter(cell => now - cell.lastClearedAt >= intervalMs);
    if (available.length) empty = available;
    else if (this.settings.maxActive !== 9 || empty.length !== 1 || active.length !== 8) return;
    if (empty.length > 1) empty = empty.filter(cell => cell.index !== this.lastCell);
    if (!empty.length) return;
    const cell = this.lastCell === -1
      ? empty.find(candidate => candidate.index === CENTER_CELL_INDEX)
      : empty[Math.floor(this.random() * empty.length)];
    if (!cell) return;
    const { moleRatioStartPercent, moleRatioEndPercent } = this.settings;
    const progress = this.easing(Math.max(0, Math.min(1, elapsedMs / this.durationMs)));
    const ratioPercent = moleRatioStartPercent + (moleRatioEndPercent - moleRatioStartPercent) * progress;
    const opening = this.openingIds.length < OPENING_RIDDLE_COUNT;
    const riddle = opening
      ? this.picker.pick(this.openingIds, 1)
      : this.picker.pick(active.map(item => item.riddle.id), ratioPercent / 100);
    if (!riddle) return;
    cell.spawn(riddle, this.settings.riddleLifetimeSec * 1000);
    if (opening) this.openingIds.push(riddle.id);
    this.lastCell = cell.index;
    this.lastSpawn = now;
  }
}
