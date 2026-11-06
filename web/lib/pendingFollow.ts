/**
 * "Sign in to follow": remembers whose profile the visitor wanted to follow
 * while they go through sign-in on /profile, so they can be sent back there
 * and the follow completes on its own.
 *
 * Stored in localStorage (not sessionStorage) because the email sign-in link
 * opens in a new tab. Expires after an hour so an abandoned sign-in doesn't
 * redirect someone much later.
 */
const KEY = "plumes-pending-follow";
const MAX_AGE_MS = 60 * 60 * 1000;

interface PendingFollow {
  uid: string;
  at: number;
}

export function setPendingFollow(uid: string): void {
  try {
    localStorage.setItem(KEY, JSON.stringify({ uid, at: Date.now() } satisfies PendingFollow));
  } catch {
    // Storage blocked — the visitor just won't be sent back automatically.
  }
}

/** The profile uid waiting to be followed, if any (and still fresh). */
export function getPendingFollow(): string | null {
  try {
    const raw = localStorage.getItem(KEY);
    if (!raw) return null;
    const p = JSON.parse(raw) as PendingFollow;
    if (typeof p?.uid !== "string" || Date.now() - p.at > MAX_AGE_MS) {
      localStorage.removeItem(KEY);
      return null;
    }
    return p.uid;
  } catch {
    return null;
  }
}

export function clearPendingFollow(): void {
  try {
    localStorage.removeItem(KEY);
  } catch {
    // ignore
  }
}
