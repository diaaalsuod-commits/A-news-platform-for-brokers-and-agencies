/*
 * What a screen keeps for its browser tab only (sessionStorage), so that a language switch or a
 * reload brings it back (SRS 3.1). Storage can be missing or refuse (private mode, a full quota):
 * every screen works without it.
 */

export function readTab(key: string): string | null {
  try {
    return window.sessionStorage.getItem(key);
  } catch {
    return null;
  }
}

export function writeTab(key: string, value: string): void {
  try {
    window.sessionStorage.setItem(key, value);
  } catch {
    // Not kept for this tab; nothing else depends on it.
  }
}
