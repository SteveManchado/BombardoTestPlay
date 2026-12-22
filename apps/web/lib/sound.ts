import { useSyncExternalStore } from 'react';

type Sound = 'bomb' | 'boom' | 'item' | 'start' | 'die' | 'win' | 'lose' | 'tie' | 'wall' | 'sudden';

const KEY = 'bb_muted_v1';
let audio: AudioContext | null = null;
let muted: boolean | null = null;
const listeners = new Set<() => void>();

function isMuted(): boolean {
  if (muted === null) {
    try {
      muted = localStorage.getItem(KEY) === '1';
    } catch {
      muted = false;
    }
  }
  return muted;
}

export function toggleMuted() {
  muted = !isMuted();
  try {
    localStorage.setItem(KEY, muted ? '1' : '0');
  } catch {
    /* no se recuerda, pero funciona */
  }
  listeners.forEach((fn) => fn());
}

export function useMuted() {
  return useSyncExternalStore(
    (fn) => {
      listeners.add(fn);
      return () => listeners.delete(fn);
    },
    isMuted,
    () => false,
  );
}

/** Los navegadores solo dejan sonar después de que la persona toque algo. */
export function unlockAudio() {
  audio ??= new AudioContext();
  if (audio.state === 'suspended') void audio.resume();
}

function tone(type: OscillatorType, from: number, to: number, secs: number, volume: number, delay = 0) {
  if (!audio) return;
  const osc = audio.createOscillator();
  const gain = audio.createGain();
  const at = audio.currentTime + delay;
  osc.type = type;
  osc.frequency.setValueAtTime(from, at);
  osc.frequency.exponentialRampToValueAtTime(to, at + secs);
  gain.gain.setValueAtTime(volume, at);
  gain.gain.exponentialRampToValueAtTime(0.001, at + secs);
  osc.connect(gain).connect(audio.destination);
  osc.start(at);
  osc.stop(at + secs);
}

export function play(sound: Sound) {
  if (isMuted() || audio?.state !== 'running') return;
  switch (sound) {
    case 'bomb':
      return tone('sine', 600, 100, 0.1, 0.25);
    case 'boom':
      return tone('sawtooth', 110, 20, 0.35, 0.3);
    case 'item':
      tone('square', 600, 620, 0.09, 0.08);
      return tone('square', 1200, 1180, 0.12, 0.08, 0.09);
    case 'start':
      return tone('triangle', 440, 880, 0.5, 0.25);
    case 'die':
      return tone('square', 420, 60, 0.45, 0.12);
    case 'wall':
      return tone('triangle', 130, 45, 0.12, 0.2);
    case 'sudden':
      return [0, 0.22, 0.44].forEach((at) => tone('sawtooth', 330, 320, 0.16, 0.12, at));
    case 'lose':
      return [392, 330, 262, 196].forEach((f, i) => tone('triangle', f, f, 0.24, 0.2, i * 0.15));
    case 'tie':
      return [440, 440].forEach((f, i) => tone('triangle', f, f, 0.2, 0.2, i * 0.22));
    case 'win':
      [523, 659, 784, 1047].forEach((f, i) => tone('triangle', f, f, 0.22, 0.22, i * 0.12));
  }
}

export function buzz(ms: number) {
  navigator.vibrate?.(ms);
}
