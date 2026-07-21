import { useEffect, useMemo, useState } from 'react';
import { apiFetch } from '../api/client';
import { toErrorMessage } from '../api/errors';
import { OvjeraStatus, WorkLog } from '../api/types';
import { PageShell } from '../components/PageShell';
import { DatePicker, formatDateHr } from '../components/DatePicker';
import { EditHistory } from '../components/EditHistory';
import {
  OVJERA_STATUS_LABEL,
  OVJERA_STATUS_BADGE,
} from '../components/WorkLogDetailModal';

const STATUS_TABS: { key: 'all' | OvjeraStatus; label: string }[] = [
  { key: 'pending', label: 'Na čekanju' },
  { key: 'approved', label: 'Odobrena' },
  { key: 'denied', label: 'Odbijena' },
  { key: 'all', label: 'Sva' },
];

/**
 * Every fueling ever assigned to the current (gorivo-flagged) user for
 * verification, not just the pending ones. The server scopes the list to
 * `gorivo.ovjeraTankiranja` and trims the edit trail to the fuel fields, so
 * this page never receives the rest of someone's work log.
 */
export function OvjereTankiranja() {
  const [logs, setLogs] = useState<WorkLog[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [busyId, setBusyId] = useState<string | null>(null);
  const [statusTab, setStatusTab] = useState<'all' | OvjeraStatus>('pending');
  const [filter, setFilter] = useState('');
  const [dateFilter, setDateFilter] = useState('');
  const [expandedId, setExpandedId] = useState<string | null>(null);

  useEffect(() => {
    apiFetch<{ logs: WorkLog[] }>('/worklogs/ovjere')
      .then((res) => setLogs(res.logs))
      .catch((err) => setError(toErrorMessage(err, 'Greška pri učitavanju ovjera')))
      .finally(() => setLoading(false));
  }, []);

  const counts = useMemo(() => {
    const c = { all: logs.length, pending: 0, approved: 0, denied: 0 };
    for (const l of logs) {
      const s = l.gorivo?.ovjeraStatus;
      if (s) c[s] += 1;
    }
    return c;
  }, [logs]);

  const filtered = useMemo(() => {
    const q = filter.trim().toLowerCase();
    return logs.filter(
      (l) =>
        (statusTab === 'all' || l.gorivo?.ovjeraStatus === statusTab) &&
        (dateFilter === '' || l.date === dateFilter) &&
        [l.machineName, l.machineInv, l.siteCode, l.siteName, l.createdByName, l.date].some(
          (s) => s.toLowerCase().includes(q)
        )
    );
  }, [logs, statusTab, filter, dateFilter]);

  const anyFilterActive = filter !== '' || dateFilter !== '';

  async function resolve(l: WorkLog, decision: 'approved' | 'denied') {
    const verb = decision === 'approved' ? 'odobriti' : 'odbiti';
    if (!confirm(`Želite li ${verb} tankiranje za ${l.machineName}?`)) return;
    setError(null);
    setBusyId(l._id);
    try {
      const res = await apiFetch<{ log: WorkLog }>(`/worklogs/${l._id}/ovjera`, {
        method: 'PATCH',
        body: JSON.stringify({ decision }),
      });
      // Keep the entry in the list — only its status changes.
      setLogs((prev) => prev.map((x) => (x._id === l._id ? res.log : x)));
    } catch (err) {
      setError(toErrorMessage(err, 'Greška pri spremanju ovjere'));
    } finally {
      setBusyId(null);
    }
  }

  return (
    <PageShell title="Ovjere tankiranja" error={error}>
      <section className="card p-4 space-y-3">
        <div className="flex flex-wrap gap-2">
          {STATUS_TABS.map((t) => (
            <button
              key={t.key}
              onClick={() => setStatusTab(t.key)}
              className={statusTab === t.key ? 'btn-primary btn-sm' : 'btn-secondary btn-sm'}
            >
              {t.label} ({counts[t.key]})
            </button>
          ))}
        </div>

        <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
          <div>
            <label className="label">Datum</label>
            <DatePicker value={dateFilter} onChange={setDateFilter} allowClear />
          </div>
          <div>
            <label className="label">Pretraga</label>
            <div className="flex items-center gap-3">
              <input
                placeholder="Stroj, gradilište, korisnik…"
                value={filter}
                onChange={(e) => setFilter(e.target.value)}
                className="field flex-1"
              />
              {anyFilterActive && (
                <button
                  onClick={() => {
                    setFilter('');
                    setDateFilter('');
                  }}
                  className="btn-secondary btn-sm shrink-0"
                >
                  Poništi
                </button>
              )}
            </div>
          </div>
        </div>
      </section>

      <section className="card overflow-hidden">
        {loading ? (
          <p className="p-4 text-slate-500">Učitavanje…</p>
        ) : (
          <div className="overflow-x-auto">
            <table className="table">
              <thead>
                <tr>
                  <th className="w-32">Datum</th>
                  <th>Stroj</th>
                  <th>Gradilište</th>
                  <th>Unio</th>
                  <th className="w-24">Litara</th>
                  <th className="w-32">Status</th>
                  <th className="w-48">Akcije</th>
                </tr>
              </thead>
              <tbody>
                {filtered.map((l) => {
                  const status = l.gorivo?.ovjeraStatus ?? '';
                  const busy = busyId === l._id;
                  const open = expandedId === l._id;
                  return [
                    <tr
                      key={l._id}
                      onClick={() => setExpandedId(open ? null : l._id)}
                      className={`cursor-pointer hover:bg-slate-50 ${
                        open ? 'bg-slate-50' : ''
                      }`}
                    >
                      <td className="text-slate-700">
                        <span className="inline-flex items-center gap-2">
                          <span
                            aria-hidden
                            className={`text-slate-400 transition-transform ${
                              open ? 'rotate-90' : ''
                            }`}
                          >
                            ›
                          </span>
                          {formatDateHr(l.date)}
                        </span>
                      </td>
                      <td className="font-medium text-slate-900">
                        {l.machineName}{' '}
                        <span className="text-slate-400 font-normal">({l.machineInv})</span>
                      </td>
                      <td className="text-slate-700">
                        {l.siteCode} — {l.siteName}
                      </td>
                      <td className="text-slate-700">{l.createdByName}</td>
                      <td className="text-slate-700">
                        {l.gorivo?.litara === undefined ? '—' : `${l.gorivo.litara} l`}
                      </td>
                      <td>
                        <span className={OVJERA_STATUS_BADGE[status] ?? 'badge'}>
                          {OVJERA_STATUS_LABEL[status] ?? '—'}
                        </span>
                      </td>
                      <td>
                        {/* Acting on a row must not also collapse or expand it. */}
                        <div className="flex gap-2" onClick={(e) => e.stopPropagation()}>
                          {status === 'pending' ? (
                            <>
                              <button
                                onClick={() => resolve(l, 'approved')}
                                disabled={busy}
                                className="btn-primary btn-sm disabled:opacity-50"
                              >
                                {busy ? '…' : 'Odobri'}
                              </button>
                              <button
                                onClick={() => resolve(l, 'denied')}
                                disabled={busy}
                                className="btn-danger btn-sm disabled:opacity-50"
                              >
                                Odbij
                              </button>
                            </>
                          ) : (
                            <span className="text-slate-400">—</span>
                          )}
                        </div>
                      </td>
                    </tr>,
                    open && (
                      <tr key={`${l._id}-detalji`} className="bg-slate-50">
                        <td colSpan={7} className="p-0">
                          <OvjeraDetails
                            log={l}
                            busy={busy}
                            onResolve={(d) => resolve(l, d)}
                          />
                        </td>
                      </tr>
                    ),
                  ];
                })}
                {filtered.length === 0 && (
                  <tr>
                    <td colSpan={7} className="text-center text-slate-400 py-6">
                      {logs.length === 0
                        ? 'Nemate nijedno tankiranje na ovjeru.'
                        : 'Nema rezultata'}
                    </td>
                  </tr>
                )}
              </tbody>
            </table>
          </div>
        )}
      </section>
    </PageShell>
  );
}

/**
 * The fueling laid out under its row. Deliberately narrow: the verifier signs
 * off on M.B. and litara, so the rest of the work log stays out of view (and,
 * for the edit trail, off the wire — the server trims it).
 */
function OvjeraDetails({
  log,
  busy,
  onResolve,
}: {
  log: WorkLog;
  busy: boolean;
  onResolve: (decision: 'approved' | 'denied') => void;
}) {
  const status = log.gorivo?.ovjeraStatus ?? '';

  return (
    <div className="border-t border-slate-200 p-4 space-y-4 text-sm">
      <div className="grid grid-cols-2 sm:grid-cols-4 gap-x-6">
        <Field label="M.B." value={log.gorivo?.mb === undefined ? '—' : String(log.gorivo.mb)} />
        <Field
          label="Litara"
          value={log.gorivo?.litara === undefined ? '—' : `${log.gorivo.litara} l`}
        />
        <Field label="Stroj" value={`${log.machineName} (${log.machineInv})`} />
        <Field label="Unio" value={log.createdByName} />
      </div>

      <EditHistory history={log.history} />

      {status === 'pending' ? (
        <div className="flex flex-wrap items-center gap-2 pt-1">
          <button
            onClick={() => onResolve('approved')}
            disabled={busy}
            className="btn-primary disabled:opacity-50"
          >
            {busy ? 'Spremanje…' : 'Odobri'}
          </button>
          <button
            onClick={() => onResolve('denied')}
            disabled={busy}
            className="btn-danger disabled:opacity-50"
          >
            Odbij
          </button>
        </div>
      ) : (
        // A resolved ovjera is final — kept readable, but nothing left to act on.
        <p className="text-slate-500">
          {status === 'approved' ? 'Tankiranje je odobreno' : 'Tankiranje je odbijeno'}
          {log.gorivo?.ovjeraResolvedAt
            ? ` ${formatDateHr(log.gorivo.ovjeraResolvedAt.slice(0, 10))}.`
            : '.'}
        </p>
      )}
    </div>
  );
}

function Field({ label, value }: { label: string; value: string }) {
  return (
    <div className="flex justify-between gap-3 py-1 border-b border-slate-200">
      <span className="text-slate-500">{label}</span>
      <span className="text-slate-900 font-medium">{value}</span>
    </div>
  );
}
