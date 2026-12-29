import { TimerFrame } from '../ui/TimerFrame.js';

const HIT_GRACE_MS = 100;
const EFFECT_MS = 380;
const EMPTY_TAP_MS = 130;
export class Cell {
  constructor(index, element, bus) {
    this.index = index;
    this.element = element;
    this.bus = bus;
    this.image = element.querySelector('img');
    this.frame = new TimerFrame(element.querySelector('svg'));
    this.frame.onComplete = now => this.expire(now);
    this.state = 'EMPTY';
    this.riddle = null;
    this.graceUntil = null;
    this.effectUntil = 0;
    this.tapUntil = 0;
    this.lastClearedAt = -Infinity;
    this.number = index + 1;
    this.spawnToken = 0;
  }
  updateLabel() {
    this.element.setAttribute('aria-label', `${this.number}番のマス${this.state === 'ACTIVE' ? '、なぞが表示中' : ''}`);
  }
  spawn(riddle, lifetimeMs) {
    if (this.state !== 'EMPTY') return false;
    this.element.classList.remove('tapped');
    this.riddle = riddle;
    this.state = 'LOADING';
    const token = ++this.spawnToken;
    this.image.src = riddle.url;
    const showImage = () => {
      if (this.spawnToken !== token || this.state !== 'LOADING') return;
      this.state = 'ACTIVE';
      this.image.hidden = false;
      this.frame.start(lifetimeMs, performance.now());
      this.element.dataset.state = 'active';
      this.updateLabel();
    };
    if (this.image.complete && this.image.naturalWidth > 0) {
      showImage();
      return true;
    }
    this.image.decode().then(showImage).catch(() => {
      if (this.spawnToken === token && this.state === 'LOADING') this.reset(performance.now());
    });
    return true;
  }
  hit(now) {
    if (this.state === 'ACTIVE') this.update(now);
    if (this.state === 'EMPTY') {
      this.tapUntil = now + EMPTY_TAP_MS;
      this.element.classList.remove('tapped');
      void this.element.offsetWidth;
      this.element.classList.add('tapped');
      return false;
    }
    const inGrace = this.state === 'GRACE' && now < this.graceUntil;
    if (this.state !== 'ACTIVE' && !inGrace) return false;
    this.frame.stop();
    this.state = this.riddle.isCorrect ? 'HIT' : 'MISS';
    this.effectUntil = now + EFFECT_MS;
    this.element.dataset.state = this.state.toLowerCase();
    this.updateLabel();
    this.bus.emit(this.riddle.isCorrect ? 'riddle:hit' : 'riddle:miss',
      { index: this.index, riddle: this.riddle });
    return true;
  }
  update(now) {
    if (this.tapUntil && now >= this.tapUntil) {
      this.tapUntil = 0;
      this.element.classList.remove('tapped');
    }
    if (this.state === 'ACTIVE') this.frame.update(now);
    if (this.state !== 'ACTIVE' && this.state !== 'LOADING') {
      // Keep fading on the original timeline even after a hit or miss.
      if (this.graceUntil !== null && !this.image.hidden) {
        const remaining = Math.max(0, this.graceUntil - now);
        this.image.style.opacity = String(remaining / HIT_GRACE_MS);
        this.image.hidden = remaining === 0;
      }
      if (this.state === 'GRACE' && now >= this.graceUntil) {
        this.state = 'EXPIRED';
        this.bus.emit('riddle:expired', { index: this.index, riddle: this.riddle });
      }
      if (this.state !== 'EMPTY' && now >= this.effectUntil) this.reset(now);
    }
  }
  expire(now) {
    if (this.state !== 'ACTIVE') return;
    this.state = 'GRACE';
    this.graceUntil = now + HIT_GRACE_MS;
    this.effectUntil = now + EFFECT_MS;
    this.image.style.opacity = '1';
    this.element.dataset.state = 'expired';
    this.updateLabel();
  }
  showPoints(points) {
    const popup = document.createElement('span');
    popup.className = `point-popup ${points >= 0 ? 'positive' : 'negative'}`;
    popup.textContent = `${points >= 0 ? '+' : '−'}${Math.abs(points)}`;
    this.element.append(popup);
    popup.addEventListener('animationend', () => popup.remove(), { once: true });
  }
  reset(now) {
    this.spawnToken++;
    this.frame.stop();
    this.lastClearedAt = now ?? -Infinity;
    this.state = 'EMPTY';
    this.riddle = null;
    this.graceUntil = null;
    this.effectUntil = 0;
    this.tapUntil = 0;
    this.element.classList.remove('tapped');
    this.element.dataset.state = 'empty';
    this.updateLabel();
    this.image.hidden = true;
    this.image.style.opacity = '';
    this.image.removeAttribute('src');
    this.element.querySelectorAll('.point-popup').forEach(node => node.remove());
  }
}
