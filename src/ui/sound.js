// Sound designers can register same-origin clips for these events as they become available.
const clips = new Map();
export const soundEvents = Object.freeze(['select', 'turn', 'summon', 'attack', 'ability', 'victory', 'screenshot']);

export function registerSound(event, source) {
  if (!soundEvents.includes(event)) throw new RangeError('Unknown game sound: ' + event);
  const url = new URL(source, location.href);
  if (url.origin !== location.origin) throw new TypeError('Game sounds must be local assets');
  const clip = new Audio(url.href);
  clip.preload = 'auto';
  clips.set(event, clip);
}

export function playSound(event) {
  const clip = clips.get(event);
  if (!clip) return;
  clip.currentTime = 0;
  void clip.play().catch(() => {});
}
