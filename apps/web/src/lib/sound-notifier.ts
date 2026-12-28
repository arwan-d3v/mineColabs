'use client';

import {
  ALLOWED_NOTIFICATION_SOUND_MODES,
  NotificationSoundMode,
  shouldPlayNotificationSound,
} from '@minecolabs/shared';

export const SOUND_MODE_STORAGE_KEY = 'mc_notif_sound_mode';
export const SOUND_PERMISSION_GRANTED_KEY = 'mc_notif_sound_granted';

let sharedAudioCtx: AudioContext | null = null;

function getAudioContextConstructor(): (typeof AudioContext) | null {
  if (typeof window === 'undefined') return null;
  const w = window as unknown as {
    AudioContext?: typeof AudioContext;
    webkitAudioContext?: typeof AudioContext;
  };
  return w.AudioContext ?? w.webkitAudioContext ?? null;
}

function getOrCreateAudioContext(): AudioContext | null {
  const Ctor = getAudioContextConstructor();
  if (!Ctor) return null;
  if (!sharedAudioCtx || sharedAudioCtx.state === 'closed') {
    sharedAudioCtx = new Ctor();
  }
  return sharedAudioCtx;
}

export function readNotificationSoundMode(): NotificationSoundMode {
  if (typeof window === 'undefined') return 'ALL';
  try {
    const raw = localStorage.getItem(SOUND_MODE_STORAGE_KEY);
    if (
      raw &&
      (ALLOWED_NOTIFICATION_SOUND_MODES as readonly string[]).includes(raw)
    ) {
      return raw as NotificationSoundMode;
    }
  } catch {
    // ignore storage errors
  }
  return 'ALL';
}

export function saveNotificationSoundMode(mode: NotificationSoundMode): void {
  if (typeof window === 'undefined') return;
  try {
    localStorage.setItem(SOUND_MODE_STORAGE_KEY, mode);
    if (mode !== 'MUTE') {
      localStorage.setItem(SOUND_PERMISSION_GRANTED_KEY, '1');
    }
  } catch {
    // ignore storage errors
  }
}

export function isSoundAudioSupported(): boolean {
  return getAudioContextConstructor() !== null;
}

export function isSoundPermissionUnlocked(): boolean {
  if (typeof window === 'undefined') return false;
  if (sharedAudioCtx && sharedAudioCtx.state === 'running') return true;
  try {
    return localStorage.getItem(SOUND_PERMISSION_GRANTED_KEY) === '1';
  } catch {
    return false;
  }
}

/**
 * Unlocks Web Audio API inside a user gesture (click/tap) so Desktop Web, Mobile PWA,
 * and Capacitor WebView satisfy browser autoplay policies without silent failures.
 */
export async function unlockNotificationAudio(): Promise<boolean> {
  const ctx = getOrCreateAudioContext();
  if (!ctx) return false;
  try {
    if (ctx.state === 'suspended') {
      await ctx.resume();
    }
    // Emit an ultra-short zero-gain pulse to guarantee iOS/Android Safari audio unlock
    const osc = ctx.createOscillator();
    const gain = ctx.createGain();
    gain.gain.value = 0.0001;
    osc.connect(gain);
    gain.connect(ctx.destination);
    const now = ctx.currentTime;
    osc.start(now);
    osc.stop(now + 0.02);

    try {
      localStorage.setItem(SOUND_PERMISSION_GRANTED_KEY, '1');
    } catch {
      // ignore
    }
    return ctx.state === 'running';
  } catch {
    return false;
  }
}

interface ToneStep {
  freq: number;
  startOffsetSec: number;
  durationSec: number;
  type: OscillatorType;
  peakGain: number;
}

function getTonePattern(severity: string): ToneStep[] {
  const sev = String(severity ?? 'INFO').toUpperCase();
  if (sev === 'CRITICAL') {
    // Unmistakable 2-pulse industrial alarm (A5 -> D6 -> A5)
    return [
      { freq: 880, startOffsetSec: 0, durationSec: 0.14, type: 'triangle', peakGain: 0.22 },
      { freq: 1174.66, startOffsetSec: 0.16, durationSec: 0.15, type: 'triangle', peakGain: 0.24 },
      { freq: 880, startOffsetSec: 0.34, durationSec: 0.18, type: 'triangle', peakGain: 0.22 },
    ];
  }
  if (sev === 'WARNING') {
    // Crisp 2-note warning chime (E5 -> G5)
    return [
      { freq: 659.25, startOffsetSec: 0, durationSec: 0.13, type: 'sine', peakGain: 0.18 },
      { freq: 783.99, startOffsetSec: 0.15, durationSec: 0.18, type: 'sine', peakGain: 0.18 },
    ];
  }
  // Gentle informative ping (D5)
  return [{ freq: 587.33, startOffsetSec: 0, durationSec: 0.16, type: 'sine', peakGain: 0.14 }];
}

/**
 * Plays a synthesized zero-dependency operational alert tone (works offline).
 * Respects the user's configured `NotificationSoundMode` unless `force = true` (e.g. Test Sound).
 */
export async function playOperationalAlertTone(
  severity: string,
  options?: { mode?: NotificationSoundMode; force?: boolean },
): Promise<boolean> {
  const mode = options?.mode ?? readNotificationSoundMode();
  if (!options?.force && !shouldPlayNotificationSound(mode, severity)) {
    return false;
  }

  const ctx = getOrCreateAudioContext();
  if (!ctx) return false;

  try {
    if (ctx.state === 'suspended') {
      await ctx.resume();
    }
    if (ctx.state !== 'running') return false;

    const now = ctx.currentTime + 0.01;
    const steps = getTonePattern(severity);

    for (const step of steps) {
      const osc = ctx.createOscillator();
      const gain = ctx.createGain();
      osc.type = step.type;
      osc.frequency.setValueAtTime(step.freq, now + step.startOffsetSec);

      const t0 = now + step.startOffsetSec;
      const tEnd = t0 + step.durationSec;
      gain.gain.setValueAtTime(0.0001, t0);
      gain.gain.exponentialRampToValueAtTime(step.peakGain, t0 + 0.015);
      gain.gain.exponentialRampToValueAtTime(0.0001, tEnd);

      osc.connect(gain);
      gain.connect(ctx.destination);
      osc.start(t0);
      osc.stop(tEnd + 0.01);
    }
    return true;
  } catch {
    return false;
  }
}
