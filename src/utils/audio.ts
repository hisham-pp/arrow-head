let sharedAudioContext: AudioContext | null = null;

function getAudioContext(): AudioContext | null {
  if (typeof window === 'undefined') return null;
  const AudioCtor =
    window.AudioContext ??
    (window as Window & { webkitAudioContext?: typeof AudioContext })
      .webkitAudioContext;
  if (!AudioCtor) return null;

  if (!sharedAudioContext) {
    sharedAudioContext = new AudioCtor();
  }
  if (sharedAudioContext.state === 'suspended') {
    void sharedAudioContext.resume().catch(() => {});
  }
  return sharedAudioContext;
}

function playTone(
  freq: number,
  durationSec: number,
  gainLevel: number,
  type: OscillatorType = 'sine',
  delaySec = 0,
): void {
  const ctx = getAudioContext();
  if (!ctx) return;

  const start = ctx.currentTime + delaySec;
  const osc = ctx.createOscillator();
  const gain = ctx.createGain();

  osc.type = type;
  osc.frequency.setValueAtTime(freq, start);

  gain.gain.setValueAtTime(0.0001, start);
  gain.gain.linearRampToValueAtTime(gainLevel, start + 0.008);
  gain.gain.exponentialRampToValueAtTime(0.0001, start + durationSec);

  osc.connect(gain);
  gain.connect(ctx.destination);

  osc.start(start);
  osc.stop(start + durationSec + 0.01);
}

/** Simple soft pop when an arrow releases. */
export function playArrowRelease(): void {
  playTone(540, 0.055, 0.065, 'sine');
}

/** Simple low muted wood knock when a direct ray is blocked. */
export function playBlockedTap(): void {
  playTone(135, 0.075, 0.09, 'sine');
}

/** Simple crisp high tap when cracking an armored arrow. */
export function playArmorCrack(): void {
  playTone(820, 0.045, 0.06, 'triangle');
}

/** Simple two-note chime when a Key arrow unlocks a padlocked arrow. */
export function playKeyUnlock(): void {
  playTone(587.33, 0.06, 0.06, 'sine', 0);
  playTone(783.99, 0.08, 0.065, 'sine', 0.055);
}

/** Simple double tick when tapping a still-locked padlock arrow. */
export function playLockedRattle(): void {
  playTone(240, 0.035, 0.06, 'triangle', 0);
  playTone(210, 0.04, 0.055, 'triangle', 0.05);
}

/** Simple soft reverse tap on undo. */
export function playUndoTap(): void {
  playTone(360, 0.045, 0.05, 'sine');
}

/** Simple gentle bell ping on hint. */
export function playHintPing(): void {
  playTone(700, 0.09, 0.05, 'sine');
}

/** Quiet micro-tick when moving selection via keyboard arrow keys. */
export function playSelectTick(): void {
  playTone(620, 0.022, 0.022, 'sine');
}

/** Soft UI click for restart / zoom controls. */
export function playUiTap(): void {
  playTone(480, 0.026, 0.028, 'sine');
}

/** Simple warm 3-note chime on level completion. */
export function playLevelComplete(): void {
  playTone(523.25, 0.14, 0.06, 'sine', 0);
  playTone(659.25, 0.14, 0.06, 'sine', 0.07);
  playTone(783.99, 0.22, 0.07, 'sine', 0.14);
}

/** Simple gentle descending two-note cue on out of hearts. */
export function playOutOfHearts(): void {
  playTone(220, 0.1, 0.07, 'sine', 0);
  playTone(165, 0.16, 0.07, 'sine', 0.09);
}
