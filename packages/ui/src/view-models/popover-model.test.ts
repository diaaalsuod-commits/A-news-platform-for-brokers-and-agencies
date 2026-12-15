import { describe, expect, it } from 'vitest';
import { trapTarget } from './popover-model';

describe('popover focus trap (NFR-14)', () => {
  it('NFR-14 Tab on the last control goes to the first; Shift+Tab on the first goes to the last', () => {
    expect(trapTarget(2, 3, false)).toBe(0);
    expect(trapTarget(0, 3, true)).toBe(2);
  });

  it('NFR-14 inside the list the browser moves the focus itself', () => {
    expect(trapTarget(0, 3, false)).toBeNull();
    expect(trapTarget(1, 3, true)).toBeNull();
  });

  it('NFR-14 from the popover itself Tab goes to the first control, Shift+Tab to the last', () => {
    expect(trapTarget(-1, 3, false)).toBe(0);
    expect(trapTarget(-1, 3, true)).toBe(2);
    expect(trapTarget(-1, 0, false)).toBeNull();
  });
});
