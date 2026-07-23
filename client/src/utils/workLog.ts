import { WorkLog } from '../api/types';

/**
 * Turned down by either signatory — the kontrola user refused the work log, or
 * the gorivo user refused its fueling. Both mean the author has to fix and
 * re-submit, so they are surfaced together.
 */
export function isRejected(l: WorkLog): boolean {
  return (
    l.potvrda?.status === 'denied' ||
    ((l.gorivo?.tankirano ?? false) && l.gorivo?.ovjeraStatus === 'denied')
  );
}

/**
 * Identifies one *particular* rejection, not just the log. Includes the decision
 * timestamps so that a log which is fixed, re-submitted and rejected again
 * counts as a new event — a dismissal must not silence the second refusal.
 */
export function rejectionKey(l: WorkLog): string {
  return [l._id, l.potvrda?.resolvedAt ?? '', l.gorivo?.ovjeraResolvedAt ?? ''].join('|');
}

/** Why a log was turned down, in Croatian, for a notification line. */
export function rejectionReason(l: WorkLog): string {
  const potvrda = l.potvrda?.status === 'denied';
  const ovjera = (l.gorivo?.tankirano ?? false) && l.gorivo?.ovjeraStatus === 'denied';
  if (potvrda && ovjera) return 'Odbijeni rad i točenje goriva';
  if (potvrda) return `Rad odbio: ${l.potvrda?.potvrdioName ?? '—'}`;
  return `Točenje goriva odbio: ${l.gorivo?.ovjeraTankiranjaName ?? '—'}`;
}

/**
 * Still waiting on somebody: the work-log confirmation is pending, or the
 * fueling verification is. Either one leaves the log unfinished.
 */
export function isPending(l: WorkLog): boolean {
  return (
    l.potvrda?.status === 'pending' ||
    ((l.gorivo?.tankirano ?? false) && l.gorivo?.ovjeraStatus === 'pending')
  );
}

/**
 * Signed off by both parties: the kontrola user confirmed the work log *and*
 * the gorivo user verified the fueling. A log with no fueling never collects a
 * second signature, so it does not qualify.
 */
export function isFullyConfirmed(l: WorkLog): boolean {
  return (
    l.potvrda?.status === 'approved' &&
    (l.gorivo?.tankirano ?? false) &&
    l.gorivo?.ovjeraStatus === 'approved'
  );
}
