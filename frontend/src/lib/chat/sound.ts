// Pure Web Audio API notification sounds for Mekong In-App Chat (zero external assets).

const MUTE_STORAGE_KEY = "mekong_chat_sound_muted";

let audioCtx: AudioContext | null = null;

function getAudioContext(): AudioContext | null {
  if (typeof window === "undefined") return null;
  if (!audioCtx) {
    const AudioCtor =
      window.AudioContext ||
      (window as unknown as { webkitAudioContext?: typeof AudioContext })
        .webkitAudioContext;
    if (!AudioCtor) return null;
    try {
      audioCtx = new AudioCtor();
    } catch {
      return null;
    }
  }
  return audioCtx;
}

export function isChatSoundMuted(): boolean {
  if (typeof window === "undefined") return false;
  try {
    return window.localStorage.getItem(MUTE_STORAGE_KEY) === "1";
  } catch {
    return false;
  }
}

export function setChatSoundMuted(muted: boolean): void {
  if (typeof window === "undefined") return;
  try {
    if (muted) {
      window.localStorage.setItem(MUTE_STORAGE_KEY, "1");
    } else {
      window.localStorage.removeItem(MUTE_STORAGE_KEY);
    }
  } catch {
    // Ignore storage errors (private browsing / WebView limits)
  }
}

export function unlockChatAudio(): void {
  const ctx = getAudioContext();
  if (!ctx) return;
  if (ctx.state === "suspended") {
    void ctx.resume().catch(() => {});
  }
}

function playTone(
  ctx: AudioContext,
  freq: number,
  startOffsetSec: number,
  durationSec: number,
  peakGain: number
): void {
  const now = ctx.currentTime + startOffsetSec;
  const osc = ctx.createOscillator();
  const gain = ctx.createGain();
  osc.type = "sine";
  osc.frequency.setValueAtTime(freq, now);

  gain.gain.setValueAtTime(0.0001, now);
  gain.gain.exponentialRampToValueAtTime(peakGain, now + 0.015);
  gain.gain.exponentialRampToValueAtTime(0.0001, now + durationSec);

  osc.connect(gain);
  gain.connect(ctx.destination);
  osc.start(now);
  osc.stop(now + durationSec + 0.02);
}

export function playIncomingMessageSound(): void {
  if (isChatSoundMuted()) return;
  const ctx = getAudioContext();
  if (!ctx || ctx.state !== "running") return;
  try {
    // Gentle 2-note ascending chime (D5 -> A5, ~180ms total)
    playTone(ctx, 587.33, 0, 0.11, 0.07);
    playTone(ctx, 880, 0.075, 0.13, 0.065);
  } catch {
    // Non-fatal
  }
}

export function playSentMessageSound(): void {
  if (isChatSoundMuted()) return;
  const ctx = getAudioContext();
  if (!ctx || ctx.state !== "running") return;
  try {
    // Subtle soft pop (~70ms)
    playTone(ctx, 520, 0, 0.045, 0.035);
    playTone(ctx, 640, 0.03, 0.055, 0.03);
  } catch {
    // Non-fatal
  }
}
