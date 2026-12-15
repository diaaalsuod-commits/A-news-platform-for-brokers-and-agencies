/**
 * Where Tab goes inside a popover (NFR-14): from the last control back to the first, and with
 * Shift from the first to the last; null leaves the browser's own move inside. index is the
 * focused control's position, -1 when the focus is on the popover itself.
 */
export function trapTarget(index: number, count: number, shift: boolean): number | null {
  if (count === 0) return null;
  if (index === -1) return shift ? count - 1 : 0;
  if (shift && index === 0) return count - 1;
  if (!shift && index === count - 1) return 0;
  return null;
}
