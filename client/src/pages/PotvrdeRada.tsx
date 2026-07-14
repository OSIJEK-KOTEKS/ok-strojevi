import { useEffect, useState } from 'react';
import { apiFetch } from '../api/client';
import { toErrorMessage } from '../api/errors';
import { WorkLog } from '../api/types';
import { PageShell } from '../components/PageShell';
import { formatDateHr } from '../components/DatePicker';
import { EditHistory } from '../components/EditHistory';

export function PotvrdeRada() {
  const [logs, setLogs] = useState<WorkLog[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [busyId, setBusyId] = useState<string | null>(null);

  useEffect(() => {
    apiFetch<{ logs: WorkLog[] }>('/worklogs/potvrde/pending')
      .then((res) => setLogs(res.logs))
      .catch((err) => setError(toErrorMessage(err, 'Greška pri učitavanju potvrda')))
      .finally(() => setLoading(false));
  }, []);

  async function resolve(l: WorkLog, decision: 'approved' | 'denied') {
    const verb = decision === 'approved' ? 'potvrditi' : 'odbiti';
    if (!confirm(`Želite li ${verb} dnevnik za ${l.machineName}?`)) return;
    setError(null);
    setBusyId(l._id);
    try {
      await apiFetch(`/worklogs/${l._id}/potvrda`, {
        method: 'PATCH',
        body: JSON.stringify({ decision }),
      });
      // Once resolved it's no longer pending — drop it from the list.
      setLogs((prev) => prev.filter((x) => x._id !== l._id));
    } catch (err) {
      setError(toErrorMessage(err, 'Greška pri spremanju potvrde'));
    } finally {
      setBusyId(null);
    }
  }

  return (
    <PageShell title="Potvrde rada" maxWidth="max-w-3xl" mainMaxWidth="max-w-2xl" error={error}>
      {loading ? (
        <p className="text-slate-500">Učitavanje…</p>
      ) : logs.length === 0 ? (
        <div className="card p-6 text-center text-slate-500">
          Nemate dnevnika koji čekaju vašu potvrdu.
        </div>
      ) : (
        <div className="space-y-4">
          {logs.map((l) => (
            <section key={l._id} className="card p-5 space-y-4">
              <div className="flex flex-wrap items-center justify-between gap-2">
                <h2>Dnevnik na potvrdu</h2>
                <span className="badge bg-amber-100 text-amber-800">Na čekanju</span>
              </div>

              <div className="text-sm grid grid-cols-1 sm:grid-cols-2 gap-x-6 gap-y-1">
                <Row label="Datum" value={formatDateHr(l.date)} />
                <Row label="Stroj" value={`${l.machineName} (${l.machineInv})`} />
                <Row label="Gradilište" value={`${l.siteCode} — ${l.siteName}`} />
                <Row label="Unio" value={l.createdByName} />
              </div>

              {(l.opisUcinak || l.opisRezija) && (
                <div className="rounded-md border border-slate-200 bg-slate-50 p-3 text-sm space-y-2">
                  {l.opisUcinak && (
                    <div>
                      <div className="label">Opis rada u učinku</div>
                      <p className="text-slate-700 whitespace-pre-wrap">{l.opisUcinak}</p>
                    </div>
                  )}
                  {l.opisRezija && (
                    <div>
                      <div className="label">Opis rada u režiji</div>
                      <p className="text-slate-700 whitespace-pre-wrap">{l.opisRezija}</p>
                    </div>
                  )}
                </div>
              )}

              <EditHistory history={l.history} />

              <div className="flex gap-2">
                <button
                  onClick={() => resolve(l, 'approved')}
                  disabled={busyId === l._id}
                  className="btn-primary flex-1 disabled:opacity-50"
                >
                  {busyId === l._id ? 'Spremanje…' : 'Potvrdi'}
                </button>
                <button
                  onClick={() => resolve(l, 'denied')}
                  disabled={busyId === l._id}
                  className="btn-danger flex-1 disabled:opacity-50"
                >
                  Odbij
                </button>
              </div>
            </section>
          ))}
        </div>
      )}
    </PageShell>
  );
}

function Row({ label, value }: { label: string; value: string | number }) {
  return (
    <div className="flex justify-between gap-4 py-1 border-b border-slate-100 last:border-0">
      <span className="text-slate-500">{label}</span>
      <span className="text-slate-900 text-right font-medium">{value}</span>
    </div>
  );
}
