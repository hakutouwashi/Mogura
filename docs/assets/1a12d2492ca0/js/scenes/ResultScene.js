import { playSound, stopSounds } from '../core/Sound.js';
import { normalizePlayerName } from '../core/PlayerName.js';

export class ResultScene {
  constructor(context) { this.context = context; this.element = document.getElementById('result-scene'); }

  enter({ score = 0, mode = null, correctCount, maxCombo, record = false } = {}) {
    this.element.hidden = false;
    this.score = score;
    this.mode = mode;
    this.record = record;
    this.stats = document.getElementById('result-stats');
    const values = [
      ['result-correct', correctCount == null ? null : `正解 ${correctCount}問`],
      ['result-combo', maxCombo == null ? null : `最大 ${maxCombo} COMBO`]
    ];
    this.stats.hidden = !values.some(([, value]) => value != null);
    for (const [id, value] of values) {
      const item = document.getElementById(id);
      item.hidden = value == null;
      item.textContent = value ?? '';
    }
    this.startTime = performance.now();
    this.scoreFinishedAt = null;
    this.registering = false;
    this.savingName = false;
    this.entry = null;
    this.pendingAction = null;
    this.scoreElement = document.getElementById('result-score');
    this.scoreElement.textContent = '0';
    this.message = document.getElementById('result-message');
    this.message.textContent = '';
    this.retry = document.getElementById('result-retry');
    this.retry.hidden = true;
    this.form = document.getElementById('result-name-form');
    this.form.hidden = !record;
    this.form.setAttribute('aria-busy', 'false');
    this.form.classList.remove('is-pending');
    this.nameInput = document.getElementById('result-player-name');
    this.nameInput.value = '';
    this.nameInput.disabled = false;
    this.nameButton = document.getElementById('result-name-submit');
    this.nameButton.disabled = false;
    this.onRetry = () => this.registerScore();
    this.onSubmit = event => { event.preventDefault(); this.saveName(); };
    this.retry.addEventListener('click', this.onRetry);
    this.form.addEventListener('submit', this.onSubmit);
    this.onCabinet = event => {
      if (event.target === this.nameInput || event.isComposing || event.repeat ||
          event.ctrlKey || event.altKey || event.metaKey || event.shiftKey ||
          !/^(Digit|Numpad)5$/.test(event.code)) return;
      event.preventDefault();
      if (!this.retry.hidden) this.onRetry();
      else if (!this.nameInput.value) this.queueAction({ type: 'skip' });
    };
    if (record) {
      window.addEventListener('keydown', this.onCabinet);
    }
  }

  update(now) {
    const countMs = this.context.settings.resultCountUpSec * 1000;
    const progress = countMs ? Math.max(0, Math.min(1, (now - this.startTime) / countMs)) : 1;
    this.scoreElement.textContent = Math.round(this.score * (1 - (1 - progress) ** 3)).toLocaleString('ja-JP');
    if (progress === 1 && this.scoreFinishedAt === null) {
      this.scoreFinishedAt = now;
      playSound('score');
      this.scoreElement.classList.add('result-pop');
    }
    if (this.scoreFinishedAt === null || this.entry || this.registering || !this.retry.hidden) return;
    if (now >= this.scoreFinishedAt + 2000) this.registerScore();
  }

  async registerScore() {
    if (this.registering || this.entry) return;
    this.registering = true;
    this.retry.hidden = true;
    try {
      if (!this.record) {
        if (this.context.machine.current === this) this.context.machine.change('SCOREBOARD');
        return;
      }
      this.entry = await window.api.addScore({ score: this.score, mode: this.mode });
      if (this.context.machine.current !== this) return;
      this.message.textContent = '';
      this.finishPendingAction();
    } catch (error) {
      this.message.textContent = `登録できませんでした: ${error.message}`;
      this.retry.hidden = false;
      this.registering = false;
    }
  }

  saveName() {
    if (this.pendingAction) return;
    try {
      return this.queueAction({ type: 'name', name: normalizePlayerName(this.nameInput.value) });
    } catch (error) {
      this.message.textContent = error.message;
      this.nameInput.focus();
    }
  }

  queueAction(action) {
    if (this.pendingAction || this.savingName) return;
    this.pendingAction = action;
    this.nameInput.disabled = true;
    this.nameButton.disabled = true;
    this.form.classList.add('is-pending');
    this.form.setAttribute('aria-busy', 'true');
    return this.finishPendingAction();
  }

  async finishPendingAction() {
    if (!this.entry || !this.pendingAction || this.savingName) return;
    this.savingName = true;
    try {
      if (this.pendingAction.type === 'name') {
        await window.api.updateScoreName(this.entry.id, this.pendingAction.name);
      }
      if (this.context.machine.current === this) this.showScoreboard();
    } catch (error) {
      this.message.textContent = `名前を登録できませんでした: ${error.message}`;
      this.pendingAction = null;
      this.nameInput.disabled = false;
      this.nameButton.disabled = false;
      this.form.classList.remove('is-pending');
      this.form.setAttribute('aria-busy', 'false');
      this.nameInput.focus();
    } finally {
      this.savingName = false;
    }
  }

  showScoreboard() {
    this.context.machine.change('SCOREBOARD', { latestId: this.entry.id, lockedMode: this.mode });
  }

  exit() {
    stopSounds();
    this.stats.hidden = true;
    this.scoreElement.classList.remove('result-pop');
    window.removeEventListener('keydown', this.onCabinet);
    this.retry.removeEventListener('click', this.onRetry);
    this.form.removeEventListener('submit', this.onSubmit);
    this.element.hidden = true;
  }
}
