import { useCallback, useEffect, useRef, useState } from 'react';
import { useStore } from '@/store/store';
import { haptic } from '@/components/ui';

export function parseRest(rest?: string): number | undefined {
  if (!rest) return undefined;
  const m = rest.match(/(\d+):(\d{2})/);
  if (m) return Number(m[1]) * 60 + Number(m[2]);
  const s = rest.match(/(\d+)\s*s/);
  if (s) return Number(s[1]);
  return undefined;
}

let audioCtx: AudioContext | undefined;
export function beep(freq = 880, ms = 160, times = 1) {
  if (!useStore.getState().settings.sound) return;
  try {
    audioCtx ??= new (window.AudioContext || (window as unknown as { webkitAudioContext: typeof AudioContext }).webkitAudioContext)();
    for (let i = 0; i < times; i++) {
      const o = audioCtx.createOscillator();
      const g = audioCtx.createGain();
      o.frequency.value = freq;
      o.type = 'sine';
      const t0 = audioCtx.currentTime + i * (ms / 1000 + 0.08);
      g.gain.setValueAtTime(0.0001, t0);
      g.gain.exponentialRampToValueAtTime(0.25, t0 + 0.01);
      g.gain.exponentialRampToValueAtTime(0.0001, t0 + ms / 1000);
      o.connect(g).connect(audioCtx.destination);
      o.start(t0);
      o.stop(t0 + ms / 1000 + 0.02);
    }
  } catch {
    /* audio unavailable */
  }
}

export interface RestTimer {
  active: boolean;
  label: string;
  total: number;
  remaining: number;
  paused: boolean;
  start: (sec: number, label: string) => void;
  add: (sec: number) => void;
  togglePause: () => void;
  skip: () => void;
}

/** Wall-clock based rest timer (survives tab throttling). */
export function useRestTimer(): RestTimer {
  const [state, setState] = useState({ active: false, label: '', total: 0, endAt: 0, pausedLeft: 0, paused: false });
  const [now, setNow] = useState(Date.now());
  const fired = useRef(false);

  useEffect(() => {
    if (!state.active || state.paused) return;
    const id = setInterval(() => setNow(Date.now()), 200);
    return () => clearInterval(id);
  }, [state.active, state.paused]);

  const remaining = state.paused ? state.pausedLeft : Math.max(0, Math.ceil((state.endAt - now) / 1000));

  useEffect(() => {
    if (state.active && !state.paused && remaining === 0 && !fired.current) {
      fired.current = true;
      beep(988, 180, 2);
      haptic(200);
      const t = setTimeout(() => setState((s) => ({ ...s, active: false })), 1200);
      return () => clearTimeout(t);
    }
    if (remaining === 3 && state.active && !state.paused) beep(660, 90);
  }, [remaining, state.active, state.paused]);

  const start = useCallback((sec: number, label: string) => {
    fired.current = false;
    setNow(Date.now());
    setState({ active: true, label, total: sec, endAt: Date.now() + sec * 1000, pausedLeft: 0, paused: false });
  }, []);
  const add = useCallback((sec: number) => {
    fired.current = false;
    setState((s) =>
      s.paused
        ? { ...s, pausedLeft: s.pausedLeft + sec, total: s.total + sec }
        : { ...s, endAt: Math.max(s.endAt, Date.now()) + sec * 1000, total: s.total + sec },
    );
  }, []);
  const togglePause = useCallback(() => {
    setState((s) =>
      s.paused
        ? { ...s, paused: false, endAt: Date.now() + s.pausedLeft * 1000 }
        : { ...s, paused: true, pausedLeft: Math.max(0, Math.ceil((s.endAt - Date.now()) / 1000)) },
    );
  }, []);
  const skip = useCallback(() => setState((s) => ({ ...s, active: false })), []);

  return { active: state.active, label: state.label, total: state.total, remaining, paused: state.paused, start, add, togglePause, skip };
}
