import { playSound, stopSounds } from '../core/Sound.js';
import { keyIndex } from '../input/KeySource.js';
import { loadScores } from '../core/Scores.js';
export { combineScores } from '../core/Scores.js';
import { UNREGISTERED_NAME } from '../core/PlayerName.js';

const scoreboardModes = ['mole', 'fruit', 'fish'];

export function scoresForMode(entries, mode) {
  const sorted = entries.map((entry, index) => ({ ...entry, index }))
    .filter(entry => entry.mode === mode)
    .sort((a, b) => b.score - a.score || a.index - b.index);
  let rank = 0;
  return sorted.map((entry, index) => {
    if (index === 0 || entry.score !== sorted[index - 1].score) rank = index + 1;
    return { ...entry, rank };
  });
}

export function ordinalSuffix(rank) {
  const lastTwo = rank % 100;
  if (lastTwo >= 11 && lastTwo <= 13) return 'th';
  return ({ 1: 'st', 2: 'nd', 3: 'rd' })[rank % 10] || 'th';
}

export function entranceDuration(scrollDistance, cardDistance) {
  const travel = Math.hypot(scrollDistance, cardDistance);
  return Math.min(8500, Math.max(1500, Math.sqrt(travel) * 100));
}

export function entranceProgress(progress) {
  return progress ** 3 * (progress * (progress * 6 - 15) + 10);
}

export function rankDuringEntrance(ranks, progress) {
  if (!ranks.length) return null;
  const index = Math.min(ranks.length - 1, Math.round((1 - progress) * (ranks.length - 1)));
  return ranks[index];
}

export class ScoreboardScene {
  constructor(context) { this.context = context; this.element = document.getElementById('scoreboard-scene'); }

  enter({ latestId = null, lockedMode = null, demo = false } = {}) {
    this.element.hidden = false;
    this.element.scrollTop = 0;
    this.enteredAt = performance.now();
    this.latestId = latestId;
    this.lockedMode = scoreboardModes.includes(lockedMode) ? lockedMode : null;
    this.selectedMode = this.lockedMode || this.context.mode;
    this.entries = [];
    this.loading = true;
    this.loadError = '';
    this.loadToken = Symbol('scoreboard load');
    this.entranceToken = null;
    this.latestRow = null;
    this.flying = null;
    this.entranceFrame = null;
    this.tabs = document.getElementById('scoreboard-tabs');
    this.tabs.hidden = Boolean(this.lockedMode);
    this.list = document.getElementById('scoreboard-list');
    this.loadingElement = document.getElementById('scoreboard-loading');
    this.message = document.getElementById('scoreboard-message');
    this.render();
    this.onClose = () => this.context.machine.change('TITLE');
    this.onUp = () => this.scroll(-1);
    this.onDown = () => this.scroll(1);
    this.onJump = () => {
      if (this.loading) return;
      this.finishEntrance();
      this.latestRow?.scrollIntoView({ block: 'center', behavior: this.reducedMotion() ? 'auto' : 'smooth' });
      this.latestRow?.focus({ preventScroll: true });
    };
    this.onTab = event => {
      const button = event.target.closest('[data-scoreboard-mode]');
      if (button && this.tabs.contains(button)) this.selectMode(button.dataset.scoreboardMode);
    };
    this.onKey = event => {
      if (event.ctrlKey || event.altKey || event.metaKey || event.shiftKey) return;
      if (event.code === 'Escape') { event.preventDefault(); this.onClose(); return; }
      if (event.code === 'ArrowUp') { event.preventDefault(); this.onUp(); return; }
      if (event.code === 'ArrowDown') { event.preventDefault(); this.onDown(); return; }
      if (!/^(Digit|Numpad)[1-9]$/.test(event.code)) return;
      const digit = keyIndex(Number(event.code.at(-1)), this.context.settings?.keyLayout) + 1;
      if (event.repeat && ![2, 4, 6, 8].includes(digit)) return;
      if (!this.lockedMode && digit >= 1 && digit <= 3) this.selectMode(scoreboardModes[digit - 1]);
      else if ([2, 4].includes(digit)) this.onUp();
      else if ([6, 8].includes(digit)) this.onDown();
      else if (digit === 5) this.onClose();
      else if (this.lockedMode && digit === 7) this.onClose();
      else if (this.lockedMode && digit === 9) this.onJump();
      else return;
      event.preventDefault();
    };
    this.tabs.addEventListener('click', this.onTab);
    window.addEventListener('keydown', this.onKey);
    this.closeButton = document.getElementById('scoreboard-close');
    this.closeButton.addEventListener('click', this.onClose);
    this.load(this.loadToken, demo);
  }

  reducedMotion() { return Boolean(window.matchMedia?.('(prefers-reduced-motion: reduce)')?.matches); }

  selectMode(mode) {
    if (this.lockedMode || !scoreboardModes.includes(mode)) return;
    this.selectedMode = mode;
    this.element.scrollTop = 0;
    this.render();
  }

  scroll(direction) {
    if (this.loading) return;
    this.finishEntrance();
    const distance = Math.min(480, this.element.clientHeight * .65);
    this.element.scrollBy({ top: direction * distance, behavior: this.reducedMotion() ? 'auto' : 'smooth' });
  }

  render() {
    this.tabs.querySelectorAll('[data-scoreboard-mode]').forEach(button => {
      const selected = button.dataset.scoreboardMode === this.selectedMode;
      button.classList.toggle('selected', selected);
      button.setAttribute('aria-pressed', String(selected));
    });
    this.list.replaceChildren();
    this.latestRow = null;
    this.entranceRanks = [];
    this.gapLabel = null;
    this.pendingRanks = [];
    this.celebrationPending = false;
    this.newRecord = false;
    this.latestPlace = null;
    this.loadingElement.hidden = !this.loading;
    this.message.textContent = this.loadError;
    if (this.loading || this.loadError) return;
    const sorted = scoresForMode(this.entries, this.selectedMode);
    if (!sorted.length) {
      this.message.textContent = '0件';
      return;
    }
    const latestIndex = this.lockedMode ? sorted.findIndex(entry => entry.id === this.latestId) : -1;
    const latest = sorted[latestIndex];
    if (latest) this.entranceRanks = sorted.slice(latestIndex).map(entry => entry.rank);
    for (const entry of sorted) {
      const row = document.createElement('li');
      row.className = 'scoreboard-row';
      if (this.lockedMode && entry.id === this.latestId) {
        row.classList.add('scoreboard-latest');
        row.tabIndex = -1;
        this.latestRow = row;
        if (entry.rank <= 3) this.latestPlace = entry.rank;
        this.celebrationPending = entry.rank <= 3 && entry.score !== 0;
        this.newRecord = entry.rank === 1 && entry.score !== 0 && sorted[1]?.score !== entry.score;
        if (this.newRecord) row.classList.add('scoreboard-winner');
        if (entry.rank > 1) {
          // The rank counts strictly higher scores, even when this score is tied.
          const gap = sorted[entry.rank - 2].score - entry.score;
          row.classList.add('scoreboard-with-gap');
          this.gapLabel = document.createElement('span');
          this.gapLabel.className = 'scoreboard-gap';
          this.gapLabel.textContent = `あと${gap.toLocaleString('ja-JP')}点！`;
        }
      }
      // Only strictly lower scores change rank when the new score joins the list.
      const displaced = latest && entry.score < latest.score;
      const initialRank = displaced ? entry.rank - 1 : entry.rank;
      if (initialRank <= 3 && row !== this.latestRow) row.classList.add(`scoreboard-place-${initialRank}`);
      const rank = document.createElement('span');
      rank.className = 'scoreboard-rank';
      const rankNumber = document.createElement('span');
      rankNumber.textContent = String(initialRank);
      const suffix = document.createElement('small');
      suffix.textContent = ordinalSuffix(initialRank);
      if (displaced) this.pendingRanks.push({ row, rankNumber, suffix, rank: entry.rank });
      rank.append(rankNumber, suffix);
      const detail = document.createElement('span');
      detail.className = 'scoreboard-detail';
      const name = document.createElement('strong');
      name.textContent = entry.name || UNREGISTERED_NAME;
      detail.append(name);
      const score = document.createElement('strong');
      score.className = 'scoreboard-score';
      const scoreValue = document.createElement('span');
      scoreValue.textContent = entry.score.toLocaleString('ja-JP');
      const unit = document.createElement('small');
      unit.textContent = '点';
      score.append(scoreValue, unit);
      row.append(rank, detail, score);
      this.list.append(row);
    }
  }

  async load(token, demo) {
    try {
      const entries = await loadScores(this.context.settings, demo);
      if (this.loadToken !== token) return;
      this.entries = entries;
      this.loading = false;
      this.render();
      if (this.lockedMode && this.latestRow) this.startEntrance();
    } catch (error) {
      if (this.loadToken !== token) return;
      this.loading = false;
      this.loadError = `スコアを読み込めませんでした: ${error.message}`;
      this.render();
    }
  }

  startEntrance() {
    if (this.reducedMotion()) {
      this.latestRow.scrollIntoView({ block: 'center', behavior: 'auto' });
      this.finishEntrance();
      return;
    }
    const viewport = this.element.getBoundingClientRect();
    this.element.scrollTop = Math.max(0, this.element.scrollHeight - this.element.clientHeight);
    const listRect = this.list.getBoundingClientRect();
    const rowRect = this.latestRow.getBoundingClientRect();
    const flying = this.latestRow.cloneNode(true);
    flying.classList.add('scoreboard-flying');
    flying.setAttribute('aria-hidden', 'true');
    Object.assign(flying.style, {
      left: `${listRect.left}px`, top: `${viewport.top + Math.max(0, viewport.height - rowRect.height - 28)}px`, width: `${listRect.width}px`, height: `${rowRect.height}px`
    });
    // Keep the final layout for scroll calculations, but visually close the slot.
    const next = this.latestRow.nextElementSibling;
    if (next) {
      const margin = parseFloat(getComputedStyle(this.latestRow).marginTop);
      this.slotHeight = next.getBoundingClientRect().top - rowRect.top + margin;
      this.list.style.setProperty('--row-shift', `-${this.slotHeight}px`);
    }
    this.latestRow.classList.add('scoreboard-arriving');
    document.body.append(flying);
    this.flying = flying;
    this.flyingRankNumber = flying.querySelector('.scoreboard-rank span');
    this.flyingRankSuffix = flying.querySelector('.scoreboard-rank small');
    this.showFlyingRank(rankDuringEntrance(this.entranceRanks, 0));
    const token = Symbol('scoreboard entrance');
    this.entranceToken = token;
    this.entranceTimer = setTimeout(() => this.slideIntoPlace(token), 400);
  }

  slideIntoPlace(token) {
    if (this.entranceToken !== token) return;
    const viewport = this.element.getBoundingClientRect();
    const row = this.latestRow.getBoundingClientRect();
    const from = this.flying.getBoundingClientRect();
    const startScroll = this.element.scrollTop;
    const targetTop = viewport.top + (viewport.height - row.height) / 2;
    const maxScroll = Math.max(0, this.element.scrollHeight - this.element.clientHeight);
    const endScroll = Math.max(0, Math.min(maxScroll, startScroll + row.top - targetTop));
    const distance = endScroll - startScroll;
    const landingTop = row.top - distance;
    const duration = entranceDuration(distance, landingTop - from.top);
    const startedAt = performance.now();
    const openMs = Math.min(600, duration * .4);
    const frame = now => {
      if (this.entranceToken !== token) return;
      const progress = Math.max(0, Math.min(1, (now - startedAt) / duration));
      const eased = entranceProgress(progress);
      this.element.scrollTop = startScroll + distance * eased;
      this.flying.style.transform = `translate(${(row.left - from.left) * eased}px, ${((landingTop - from.top) * eased)}px)`;
      const remaining = duration * (1 - progress);
      if (this.slotHeight && remaining < openMs) {
        const opening = entranceProgress(1 - remaining / openMs);
        this.list.style.setProperty('--row-shift', `${(opening - 1) * this.slotHeight}px`);
        if (opening >= .5) this.applyRanks();
      }
      this.showFlyingRank(rankDuringEntrance(this.entranceRanks, eased));
      if (progress < 1) this.entranceFrame = requestAnimationFrame(frame);
      else this.finishEntrance();
    };
    this.entranceFrame = requestAnimationFrame(frame);
  }

  showFlyingRank(rank) {
    if (rank === null || !this.flyingRankNumber) return;
    this.flyingRankNumber.textContent = String(rank);
    this.flyingRankSuffix.textContent = ordinalSuffix(rank);
  }

  applyRanks() {
    for (const { row, rankNumber, suffix, rank } of this.pendingRanks ?? []) {
      rankNumber.textContent = String(rank);
      suffix.textContent = ordinalSuffix(rank);
      if (rank <= 4) row.classList.remove(`scoreboard-place-${rank - 1}`);
      if (rank <= 3) row.classList.add(`scoreboard-place-${rank}`);
    }
    this.pendingRanks = [];
  }

  celebrate() {
    if (this.newRecord) {
      this.latestRow.classList.add('scoreboard-record');
      playSound('record');
    }
    const count = this.newRecord ? 42 : 14;
    if (this.reducedMotion()) return;
    const layer = document.createElement('div');
    layer.className = 'scoreboard-confetti';
    layer.setAttribute('aria-hidden', 'true');
    for (let i = 0; i < count; i++) {
      const piece = document.createElement('i');
      piece.style.left = `${(i + Math.random()) * 100 / count}%`;
      piece.style.animationDelay = `${Math.random() * 350}ms`;
      piece.style.setProperty('--drift', `${Math.random() * 24 - 12}vw`);
      layer.append(piece);
    }
    this.element.append(layer);
    this.confetti = layer;
    this.confettiTimer = setTimeout(() => layer.remove(), 1800);
  }

  finishEntrance(emphasize = true) {
    if (this.slotHeight) this.list.style.removeProperty('--row-shift');
    this.slotHeight = 0;
    if (emphasize) this.applyRanks();
    else this.pendingRanks = [];
    this.entranceToken = null;
    clearTimeout(this.entranceTimer);
    if (this.entranceFrame !== null) globalThis.cancelAnimationFrame?.(this.entranceFrame);
    this.entranceFrame = null;
    this.flying?.remove();
    this.flying = null;
    this.flyingRankNumber = null;
    this.flyingRankSuffix = null;
    this.latestRow?.classList.remove('scoreboard-arriving');
    if (emphasize && this.latestRow) {
      this.latestRow.classList.add('scoreboard-emphasis');
      if (this.latestPlace) this.latestRow.classList.add(`scoreboard-place-${this.latestPlace}`);
      if (this.celebrationPending) {
        this.celebrationPending = false;
        this.celebrate();
      }
      if (this.gapLabel) this.latestRow.append(this.gapLabel);
      this.gapLabel = null;
    }
  }

  update(now) {
    const returnMs = this.context.settings.resultAutoReturnSec * 1000;
    if (returnMs && now - this.enteredAt >= returnMs) this.context.machine.change('TITLE');
  }

  exit() {
    stopSounds();
    this.loadToken = null;
    this.finishEntrance(false);
    clearTimeout(this.confettiTimer);
    this.confetti?.remove();
    this.confetti = null;
    this.gapLabel = null;
    this.list.replaceChildren?.();
    this.closeButton.removeEventListener('click', this.onClose);
    this.tabs.removeEventListener('click', this.onTab);
    window.removeEventListener('keydown', this.onKey);
    this.element.hidden = true;
  }
}
