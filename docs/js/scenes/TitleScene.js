import { enableSound } from '../core/Sound.js';
import { MODES, OPENING_RIDDLE_COUNT, RIDDLE_GROUPS } from '../core/Modes.js';

import { keyIndex } from '../input/KeySource.js';

const IDLE_MS = 3000;
const STEP_MS = 800;
const PAUSE_MS = 2000;
const START_MS = 400;

export class TitleScene {
  constructor(context) {
    this.context = context;
    this.element = document.getElementById('title-scene');
    this.board = document.getElementById('title-board');
    this.cells = [...this.board.querySelectorAll('[data-title-action]')];
    this.start = document.getElementById('start-button');
    this.demo = [document.getElementById('previous-target'), document.getElementById('next-target'), this.start];
    this.motion = window.matchMedia('(prefers-reduced-motion: reduce)');
    this.effects = new Map();
  }
  select(offset) {
    const index = MODES.findIndex(mode => mode.group === this.context.mode);
    this.context.mode = MODES[(index + offset + MODES.length) % MODES.length].group;
    this.updateSelection();
    this.board.classList.remove('title-switch-previous', 'title-switch-next');
    void this.board.offsetWidth;
    this.board.classList.add(offset < 0 ? 'title-switch-previous' : 'title-switch-next');
  }
  updateSelection() {
    const { riddles, settings, mode } = this.context;
    const index = MODES.findIndex(item => item.group === mode);
    const selected = MODES[index];
    const previous = MODES[(index - 1 + MODES.length) % MODES.length];
    const next = MODES[(index + 1) % MODES.length];
    const correct = riddles[mode]?.length || 0;
    const incorrect = RIDDLE_GROUPS.filter(group => group !== mode)
      .reduce((total, group) => total + (riddles[group]?.length || 0), 0);
    this.canStart = correct >= OPENING_RIDDLE_COUNT && incorrect > 0;
    document.getElementById('target-name').textContent = selected.label;
    document.getElementById('previous-target-name').textContent = previous.label;
    document.getElementById('next-target-name').textContent = next.label;
    const warning = document.getElementById('title-warning');
    warning.textContent = correct < OPENING_RIDDLE_COUNT
      ? `riddles/${mode} に画像を${OPENING_RIDDLE_COUNT}枚以上入れてください。`
      : !incorrect
        ? '正解以外の画像が必要です。ほかの riddles フォルダーに画像を1枚以上入れてください。'
        : correct + incorrect <= settings.maxActive
          ? `画像が少ないため、同時表示時に同じ画像が出る場合があります。現在 ${correct + incorrect} 枚 / 同時表示 ${settings.maxActive} 枚`
          : '';
    warning.hidden = !warning.textContent;
    this.start.setAttribute('aria-disabled', String(!this.canStart));
    this.start.setAttribute('aria-label', `${selected.label}でゲームをはじめる`);
    document.getElementById('previous-target').setAttribute('aria-label', `${previous.label}にきりかえる`);
    document.getElementById('next-target').setAttribute('aria-label', `${next.label}にきりかえる`);
  }
  clearEffect(cell) {
    clearTimeout(this.effects.get(cell));
    this.effects.delete(cell);
    cell.classList.remove('tapped', 'demo-start');
    if (this.demoCell === cell) this.demoCell = null;
  }
  react(cell) {
    this.clearEffect(cell);
    void cell.offsetWidth;
    cell.classList.add('tapped');
    this.effects.set(cell, setTimeout(() => this.clearEffect(cell), 250));
  }
  resetDemo() {
    clearTimeout(this.demoTimer);
    if (this.demoCell) this.clearEffect(this.demoCell);
    if (!this.motion.matches && !this.starting) {
      this.demoTimer = setTimeout(() => this.showStep(0), IDLE_MS);
    }
  }
  showStep(index) {
    const cell = this.demo[index];
    this.react(cell);
    this.demoCell = cell;
    if (cell === this.start) cell.classList.add('demo-start');
    const last = index === (this.canStart ? 2 : 1);
    this.demoTimer = setTimeout(() => this.showStep(last ? 0 : index + 1), last ? PAUSE_MS : STEP_MS);
  }
  press(cell) {
    if (this.starting) return;
    this.resetDemo();
    if (!cell) return;
    enableSound();
    this.react(cell);
    switch (cell.dataset.titleAction) {
      case 'previous': this.select(-1); break;
      case 'next': this.select(1); break;
      case 'start':
        if (!this.canStart) return;
        this.starting = true;
        clearTimeout(this.demoTimer);
        this.startTimer = setTimeout(() => this.context.machine.change('PLAYING'), START_MS);
        break;
    }
  }
  enter() {
    this.element.hidden = false;
    this.starting = false;
    this.updateSelection();
    this.onActivity = () => this.resetDemo();
    this.onBoardClick = event => this.press(event.target.closest('[data-title-action]'));
    this.onKey = event => {
      if (this.starting) return;
      if (event.repeat || event.ctrlKey || event.altKey || event.metaKey || event.shiftKey) {
        this.resetDemo();
        return;
      }
      if (event.code === 'KeyZ') {
        event.preventDefault();
        this.context.machine.change('OPTIONS');
        return;
      }
      const shortcuts = { ArrowLeft: 3, ArrowRight: 5, Space: 7, Enter: 7 };
      const index = /^(Digit|Numpad)[1-9]$/.test(event.code)
        ? keyIndex(Number(event.code.at(-1)), this.context.settings.keyLayout)
        : shortcuts[event.code];
      if (index !== undefined) event.preventDefault();
      this.press(this.cells[index]);
    };
    window.addEventListener('keydown', this.onKey);
    window.addEventListener('pointerdown', this.onActivity);
    this.motion.addEventListener('change', this.onActivity);
    this.board.addEventListener('click', this.onBoardClick);
    this.resetDemo();
  }
  update() {}
  exit() {
    this.element.hidden = true;
    clearTimeout(this.startTimer);
    clearTimeout(this.demoTimer);
    for (const cell of this.effects.keys()) this.clearEffect(cell);
    this.board.classList.remove('title-switch-previous', 'title-switch-next');
    window.removeEventListener('keydown', this.onKey);
    window.removeEventListener('pointerdown', this.onActivity);
    this.motion.removeEventListener('change', this.onActivity);
    this.board.removeEventListener('click', this.onBoardClick);
  }
}
