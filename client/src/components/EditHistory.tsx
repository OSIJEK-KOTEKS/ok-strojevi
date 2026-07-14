import { WorkLogRevision } from '../api/types';

function formatStamp(iso: string): string {
  const d = new Date(iso);
  if (Number.isNaN(d.getTime())) return iso;
  return d.toLocaleString('hr-HR', {
    day: '2-digit',
    month: '2-digit',
    year: 'numeric',
    hour: '2-digit',
    minute: '2-digit',
  });
}

/**
 * The full edit trail of a work log, oldest first. Shown to whoever reviews the
 * entry so an edit can never quietly change what they are approving.
 */
export function EditHistory({ history }: { history?: WorkLogRevision[] }) {
  if (!history || history.length === 0) {
    return (
      <div className="text-sm">
        <div className="label">Povijest izmjena</div>
        <p className="text-slate-500">Dnevnik nije mijenjan nakon predaje.</p>
      </div>
    );
  }

  return (
    <div className="text-sm">
      <div className="label">
        Povijest izmjena{' '}
        <span className="text-slate-400 font-normal">({history.length})</span>
      </div>
      <ol className="space-y-3">
        {history.map((rev, i) => (
          <li
            key={i}
            className="rounded-md border border-slate-200 bg-slate-50 p-3 space-y-2"
          >
            <div className="flex flex-wrap items-center justify-between gap-2">
              <span className="font-medium text-slate-900">{rev.editedByName}</span>
              <span className="text-slate-500">{formatStamp(rev.editedAt)}</span>
            </div>
            <ul className="space-y-1">
              {rev.changes.map((c, j) => (
                <li key={j} className="flex flex-wrap gap-x-2">
                  <span className="text-slate-500">{c.field}:</span>
                  <span className="text-red-700 line-through">{c.from}</span>
                  <span className="text-slate-400">→</span>
                  <span className="text-green-800 font-medium">{c.to}</span>
                </li>
              ))}
            </ul>
          </li>
        ))}
      </ol>
    </div>
  );
}
