// Subtle micro-haptics helper for tactile mobile gratification (Android Web/PWA).
// Safely no-ops on desktop or browsers without Vibration API (e.g. iOS Safari).

function vibrate(pattern) {
  try {
    if (typeof navigator !== 'undefined' && typeof navigator.vibrate === 'function') {
      navigator.vibrate(pattern);
    }
  } catch {
    // Ignore vibration permission or unsupported platform errors
  }
}

export function hapticTick() {
  vibrate(10);
}

export function hapticPop() {
  vibrate(18);
}

export function hapticLove() {
  vibrate([16, 40, 24]);
}

export function hapticCelebration() {
  vibrate([22, 45, 22, 45, 42]);
}
