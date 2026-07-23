import { useState } from 'react';
import { WorkLog } from '../api/types';
import { formatDateHr } from './DatePicker';
import { rejectionKey, rejectionReason } from '../utils/workLog';

const STORAGE_KEY = 'odbijeni-dnevnici-skriveni';

/** Rejection keys the user has dismissed, from the last session onwards. */
function readDismissed(): Set<string> {
  try {
    const raw = localStorage.getItem(STORAGE_KEY);
    return new Set(raw ? (JSON.parse(raw) as string[]) : []);
  } catch {
    // A corrupt or unavailable store must not cost the user the warning.
    return new Set();
  }
}

function writeDismissed(keys: Set<string>): void {
  try {
    localStorage.setItem(STORAGE_KEY, JSON.stringify([...keys]));
  } catch {
    // Private-mode quota failures are not worth surfacing; the banner simply
    // reappears next time.
  }
}

/**
 * A loud red banner listing the author's rejected work logs.
 *
 * Entries are hidden one at a time — there is no "hide all", so a stack of
 * rejections cannot be cleared without reading each one. A dismissal is keyed to
 * the decision timestamps, so a log that is fixed, re-submitted and rejected
 * again raises a fresh warning rather than staying silent. The banner also
 * clears itself once a log is edited, which resets it to 'pending'.
 */
export function OdbijeniDnevnici({
  logs,
  onOpen,
}: {
  logs: WorkLog[];
  onOpen?: (log: WorkLog) => void;
}) {
  const [dismissed, setDismissed] = useState<Set<string>>(readDismissed);

  const visible = logs.filter((l) => !dismissed.has(rejectionKey(l)));
  if (visible.length === 0) return null;

  function hide(key: string) {
    setDismissed((prev) => {
      const next = new Set([...prev, key]);
      // Keep only keys still in play, so the store cannot grow without bound.
      const live = new Set(logs.map(rejectionKey));
      const pruned = new Set([...next].filter((k) => live.has(k)));
      writeDismissed(pruned);
      return pruned;
    });
  }

  return (
    <section className="rounded-lg border-2 border-red-400 bg-red-50 p-4 space-y-3">
      <div className="flex items-start gap-3">
        <span aria-hidden className="text-2xl leading-none">
          ⚠️
        </span>
        <div>
          <h2 className="text-red-800 font-bold">
            {visible.length === 1
              ? 'Vaš dnevnik je odbijen'
              : `${visible.length} vaših dnevnika je odbijeno`}
          </h2>
          <p className="text-sm text-red-700">
            Ispravite dnevnik i ponovno ga pošaljite na potvrdu.
          </p>
        </div>
      </div>

      <ul className="space-y-2">
        {visible.map((l) => (
          <li
            key={l._id}
            className="rounded-md border border-red-200 bg-white px-3 py-2 text-sm flex flex-wrap items-center justify-between gap-2"
          >
            <div>
              <span className="font-medium text-slate-900">
                {formatDateHr(l.date)} — {l.machineName}
              </span>
              <span className="text-slate-500"> ({l.siteCode})</span>
              <div className="text-red-700">{rejectionReason(l)}</div>
            </div>
            <div className="flex gap-2 shrink-0">
              {onOpen && (
                <button onClick={() => onOpen(l)} className="btn-danger btn-sm">
                  Ispravi
                </button>
              )}
              <button
                onClick={() => hide(rejectionKey(l))}
                aria-label="Sakrij ovu obavijest"
                className="btn-secondary btn-sm"
              >
                Sakrij
              </button>
            </div>
          </li>
        ))}
      </ul>
    </section>
  );
}
