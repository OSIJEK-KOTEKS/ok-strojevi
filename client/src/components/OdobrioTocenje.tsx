import { WorkLog } from '../api/types';

/**
 * The "Odobrio točenje" cell, shared by the admin and the personal log lists.
 *
 * Only an approved ovjera names anyone — that name is the signature on the
 * fueling. A denied one shows "Ne — Odbijeno" in red, since a refusal is what
 * the reader needs to spot. Everything else (no fueling, or still pending) is a
 * dash: the Točio and Potvrda columns already say which of the two it is.
 */
export function OdobrioTocenje({ log }: { log: WorkLog }) {
  if (!log.gorivo?.tankirano) return <span className="text-slate-400">—</span>;

  if (log.gorivo.ovjeraStatus === 'approved') {
    return (
      <span className="text-blue-700 font-medium">
        {log.gorivo.ovjeraTankiranjaName ?? '—'}
      </span>
    );
  }

  if (log.gorivo.ovjeraStatus === 'denied') {
    return <span className="text-red-700 font-medium">Ne — Odbijeno</span>;
  }

  return <span className="text-slate-400">—</span>;
}
