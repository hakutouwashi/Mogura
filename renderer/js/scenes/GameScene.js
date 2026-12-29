import { playSound, stopSounds } from '../core/Sound.js';
import { Board } from '../game/Board.js';
import { GameTimer } from '../game/GameTimer.js';
import { RiddlePicker } from '../game/RiddlePicker.js';
import { ScoreManager } from '../game/ScoreManager.js';
import { SpawnController } from '../game/SpawnController.js';
import { InputManager } from '../input/InputManager.js';
import { MouseSource } from '../input/MouseSource.js';
import { KeySource } from '../input/KeySource.js';
import { ScoreDisplay } from '../ui/ScoreDisplay.js';

export class GameScene {
  constructor(context) {
    this.context = context;
    this.element = document.getElementById('game-scene');
    this.board = new Board(document.getElementById('board'), context.bus);
    this.scoreDisplay = new ScoreDisplay(document.getElementById('score-value'));
    this.combo = this.element.querySelector('.combo-count');
    this.pickers = new Map();
  }
  enter() {
    this.element.hidden = false;
    this.element.classList.add('playing');
    const { settings, riddles, bus } = this.context;
    this.board.reset();
    this.board.setKeyLayout(settings.keyLayout);
    this.score = new ScoreManager(settings.allowNegativeScore);
    this.streak = 0;
    this.scoreDisplay.set(0);
    this.timer = new GameTimer(settings.gameDurationSec * 1000, bus);
    let picker = this.pickers.get(this.context.mode);
    if (!picker) {
      picker = new RiddlePicker(riddles, this.context.mode, settings.moleRatioStartPercent);
      this.pickers.set(this.context.mode, picker);
    }
    this.spawner = new SpawnController(this.board, settings, picker);
    const now = performance.now();
    this.correctCount = 0;
    this.maxCombo = 0;
    this.phase = 'countdown';
    this.countdownAt = now;
    this.cue = document.getElementById('game-cue');
    this.cue.hidden = false;
    this.cue.textContent = '3';
    this.lastTen = false;
    this.timeElement = document.getElementById('time-value');
    this.timeElement.textContent = String(settings.gameDurationSec);
    this.timeElement.classList.remove('low');
    this.input = new InputManager(bus);
    this.input.registerSource(new MouseSource(this.board.element));
    this.input.registerSource(new KeySource(() => this.context.settings));
    this.input.start();
    this.onLeave = () => this.context.machine.change('TITLE');
    this.onKey = event => {
      if (!event.repeat && event.code === 'Escape') {
        event.preventDefault();
        this.onLeave();
      }
    };
    window.addEventListener('keydown', this.onKey);
    this.unsubscribe = [
      bus.on('cell:hit', ({ index }) => {
        if (this.phase !== 'playing') return;
        const now = performance.now();
        this.timer.update(now);
        if (this.timer.finished) return;
        const cell = this.board.cells[index];
        if (cell?.state === 'EMPTY') playSound('empty');
        cell?.hit(now);
      }),
      bus.on('riddle:hit', ({ index }) => this.record(index, true, settings)),
      bus.on('riddle:miss', ({ index }) => this.record(index, false, settings)),
      bus.on('game:timeup', () => this.finish())
    ];
  }
  finish() {
    if (this.phase !== 'playing') return;
    this.phase = 'finished';
    this.resultAt = performance.now() + 1000;
    this.input.stop();
    this.board.cells.forEach(cell => {
      if (cell.state === 'LOADING') cell.reset();
    });
    this.element.classList.add('finished');
    this.element.classList.remove('last-ten');
    this.timeElement.textContent = '0';
    this.updateCombo();
    this.cue.textContent = '終了！';
    this.cue.hidden = false;
    playSound('end');
  }
  record(index, correct, settings) {
    if (this.phase !== 'playing') return;
    playSound(correct ? 'hit' : 'miss');
    if (correct) this.correctCount++;
    const broken = !correct && this.streak > 0;
    const { scoreHitMole, scoreHitOther, comboBonusInterval, comboBonusPoints } = settings;
    const points = correct ? scoreHitMole : -scoreHitOther;
    this.streak = correct ? this.streak + 1 : 0;
    this.score.add(points);
    this.maxCombo = Math.max(this.maxCombo, this.streak);
    if (broken) {
      this.bonusUntil = null;
      this.combo.classList.remove('bonus');
      this.combo.classList.add('broken');
      this.breakUntil = performance.now() + 220;
    } else this.updateCombo();
    if (correct && comboBonusInterval > 0 && comboBonusPoints > 0 &&
        this.streak % comboBonusInterval === 0) {
      this.score.add(comboBonusPoints);
      this.combo.textContent += ` +${comboBonusPoints}`;
      void this.combo.offsetWidth;
      this.combo.classList.add('bonus');
      this.bonusUntil = performance.now() + 800;
      playSound('bonus');
    }
    this.scoreDisplay.set(this.score.total);
    this.scoreDisplay.react(correct);
    this.board.cells[index].showPoints(points);
  }
  updateCombo() {
    this.breakUntil = null;
    this.bonusUntil = null;
    this.combo.classList.remove('broken', 'bonus');
    this.combo.hidden = this.streak === 0;
    this.combo.textContent = this.streak ? `${this.streak} COMBO!` : '';
  }
  update(now) {
    if (this.phase === 'finished') {
      if (now >= this.resultAt) this.context.machine.change('RESULT', {
        score: this.score.total, mode: this.context.mode, record: !this.context.preview,
        correctCount: this.correctCount, maxCombo: this.maxCombo
      });
      return;
    }
    if (this.phase === 'countdown') {
      const elapsed = now - this.countdownAt;
      if (elapsed < 3500) {
        this.cue.textContent = elapsed < 3000 ? String(3 - Math.floor(Math.max(0, elapsed) / 1000)) : 'スタート';
        return;
      }
      this.phase = 'playing';
      this.cue.hidden = true;
      this.timer.start(now);
      this.spawner.start(now);
    }
    this.timer.update(now);
    if (this.phase !== 'playing') return;
    if (this.breakUntil && now >= this.breakUntil) this.updateCombo();
    if (this.bonusUntil && now >= this.bonusUntil) this.updateCombo();
    this.board.update(now);
    this.spawner.update(now);
    const seconds = Math.ceil(this.timer.remainingMs(now) / 1000);
    this.timeElement.textContent = String(seconds);
    if (seconds <= 10 && !this.lastTen) {
      this.lastTen = true;
      this.element.classList.add('last-ten');
      this.timeElement.classList.add('low');
      playSound('ten');
    }
  }
  exit() {
    this.phase = null;
    stopSounds();
    this.cue.hidden = true;
    this.element.classList.remove('finished', 'last-ten');
    this.streak = 0;
    this.updateCombo();
    window.removeEventListener('keydown', this.onKey);
    this.input.stop();
    this.unsubscribe.forEach(off => off());
    this.board.reset();
    this.element.classList.remove('playing');
    this.element.hidden = true;
  }
}
