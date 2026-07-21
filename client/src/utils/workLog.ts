import { WorkLog } from '../api/types';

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
