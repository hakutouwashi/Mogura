// Short pitch sweeps, in Hz and seconds. No sound files or network access.
const cues = {
  hit: [650, 1250, .105],
  miss: [220, 75, .19, 'triangle'],
  empty: [150, 90, .05],
  bonus: [900, 2100, .26],
  ten: [470, 470, .22],
  end: [510, 130, .54, 'triangle'],
  score: [360, 720, .16],
  record: [550, 1800, .48, 'triangle']
};

let context;
const active = new Set();

export function enableSound() {
  try {
    context ??= new window.AudioContext();
    if (context.state === 'suspended') context.resume().catch(() => {});
  } catch { /* Audio is optional. */ }
}

export function playSound(cue) {
  if (context?.state !== 'running') return;
  try {
    const [start, end, duration, type = 'sine'] = cues[cue];
    const tone = context.createOscillator();
    const gain = context.createGain();
    const now = context.currentTime;
    tone.type = type;
    tone.frequency.setValueAtTime(start, now);
    tone.frequency.exponentialRampToValueAtTime(end, now + duration);
    gain.gain.setValueAtTime(0, now);
    gain.gain.linearRampToValueAtTime(.075, now + .008);
    gain.gain.exponentialRampToValueAtTime(.0001, now + duration);
    tone.connect(gain).connect(context.destination);
    tone.onended = () => active.delete(tone);
    tone.start(now);
    tone.stop(now + duration);
    active.add(tone);
  } catch { /* Keep playing even if the output device is unavailable. */ }
}

export function stopSounds() {
  for (const tone of active) tone.disconnect();
  active.clear();
}
