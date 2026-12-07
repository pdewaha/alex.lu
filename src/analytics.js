/**
 * Privacy-first Umami Cloud custom event helper (no PII, never throws if blocked).
 */
export function trackEvent(name, data) {
  try {
    if (typeof window !== 'undefined' && typeof window.umami?.track === 'function') {
      if (data && Object.keys(data).length > 0) {
        window.umami.track(name, data);
      } else {
        window.umami.track(name);
      }
    }
  } catch {
    // ignore analytics errors or blockers
  }
}
