/**
 * An hour figure for a table cell: `12 h`, or a dash when it was never entered.
 * A stored 0 is a real answer and prints as `0 h`.
 */
export function fmtSati(value?: number): string {
  return value === undefined || value === null ? '—' : `${value} h`;
}
