/**
 * Canonical Gender-Matched Default Avatars for alex.lu
 *
 * Uses one consistent realistic portrait for women (`avatar-2.jpg`), one for men
 * (`avatar-1.jpg`), and one neutral nightlife atmosphere shot (`avatar-x-1.jpg`) for
 * unspecified gender. Because the single placeholder repeats across photo-less
 * accounts, it blends naturally into the photo grid while making it immediately
 * obvious at a glance who has uploaded a real profile picture.
 */

export const DEFAULT_AVATARS = {
  f: '/assets/avatars/avatar-2.jpg',
  m: '/assets/avatars/avatar-1.jpg',
  '-': '/assets/avatars/avatar-x-1.jpg'
};

export function normalizeGender(gender) {
  if (gender === 'f' || gender === 'm') return gender;
  return '-';
}

export function isDefaultAvatarUrl(url) {
  if (!url || typeof url !== 'string') return true;
  const clean = url.trim();
  if (!clean) return true;
  return clean.startsWith('/assets/avatars/');
}

export function getDefaultAvatar(gender) {
  return DEFAULT_AVATARS[normalizeGender(gender)];
}

/**
 * Resolves the effective avatar URL for a user:
 * - Real uploaded photos (Firebase Storage / external URLs) are returned unchanged.
 * - Missing URLs or any `/assets/avatars/*` placeholder always resolve to the single
 *   gender-matched default photo (`avatar-2.jpg` for women, `avatar-1.jpg` for men,
 *   `avatar-x-1.jpg` for unspecified gender).
 */
export function resolveAvatarUrl(url, gender) {
  if (!isDefaultAvatarUrl(url)) return url;
  return getDefaultAvatar(gender);
}
