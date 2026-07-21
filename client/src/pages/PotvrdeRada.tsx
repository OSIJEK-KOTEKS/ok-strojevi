import { useEffect, useMemo, useState } from 'react';
import { apiFetch } from '../api/client';
import { toErrorMessage } from '../api/errors';
import { OvjeraStatus, WorkLog, WorkLogParams } from '../api/types';
import { PageShell } from '../components/PageShell';
import { DatePicker, formatDateHr } from '../components/DatePicker';
import {
  WorkLogDetailModal,
  OVJERA_STATUS_LABEL,
  OVJERA_STATUS_BADGE,
} from '../components/WorkLogDetailModal';

const STATUS_TABS: { key: 'all' | OvjeraStatus; label: string }[] = [
  { key: 'pending', label: 'Na čekanju' },
  { key: 'approved', label: 'Odobreni' },
  { key: 'denied', label: 'Odbijeni' },
  { key: 'all', label: 'Svi' },
];

/**
 * Every work log ever assigned to the current (kontrola-flagged) user for
 * confirmation — not just the pending ones. The server scopes the list to
 * `potvrda.potvrdioId`, so logs sent to someone else are never fetched.
 * A decision can be revised later, so the buttons stay available on resolved
 * logs too; only the one matching the current status is disabled.
 */
export function PotvrdeRada() {
  const [logs, setLogs] = useState<WorkLog[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [busyId, setBusyId] = useState<string | null>(null);
  const [statusTab, setStatusTab] = useState<'all' | OvjeraStatus>('pending');
  const [filter, setFilter] = useState('');
  const [dateFilter, setDateFilter] = useState('');
  const [selected, setSelected] = useState<WorkLog | null>(null);
  const [expandedId, setExpandedId] = useState<string | null>(null);

  useEffect(() => {
    apiFetch<{ logs: WorkLog[] }>('/worklogs/potvrde')
      .then((res) => setLogs(res.logs))
      .catch((err) => setError(toErrorMessage(err, 'Greška pri učitavanju potvrda')))
      .finally(() => setLoading(false));
  }, []);

  const counts = useMemo(() => {
    const c = { all: logs.length, pending: 0, approved: 0, denied: 0 };
    for (const l of logs) {
      const s = l.potvrda?.status;
      if (s) c[s] += 1;
    }
    return c;
  }, [logs]);

  const filtered = useMemo(() => {
    const q = filter.trim().toLowerCase();
    return logs.filter(
      (l) =>
        (statusTab === 'all' || l.potvrda?.status === statusTab) &&
        (dateFilter === '' || l.date === dateFilter) &&
        [l.machineName, l.machineInv, l.siteCode, l.siteName, l.createdByName, l.date].some(
          (s) => s.toLowerCase().includes(q)
        )
    );
  }, [logs, statusTab, filter, dateFilter]);

  const anyFilterActive = filter !== '' || dateFilter !== '';

  async function resolve(l: WorkLog, decision: 'approved' | 'denied') {
    const verb = decision === 'approved' ? 'potvrditi' : 'odbiti';
    if (!confirm(`Želite li ${verb} dnevnik za ${l.machineName}?`)) return;
    setError(null);
    setBusyId(l._id);
    try {
      const res = await apiFetch<{ log: WorkLog }>(`/worklogs/${l._id}/potvrda`, {
        method: 'PATCH',
        body: JSON.stringify({ decision }),
      });
      // Keep the log in the list — only its status changes.
      setLogs((prev) => prev.map((x) => (x._id === l._id ? res.log : x)));
      setSelected((prev) => (prev && prev._id === l._id ? res.log : prev));
    } catch (err) {
      setError(toErrorMessage(err, 'Greška pri spremanju potvrde'));
    } finally {
      setBusyId(null);
    }
  }

  return (
    <PageShell title="Potvrde rada" error={error}>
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
                  <th className="w-32">Status</th>
                  <th className="w-56">Akcije</th>
                </tr>
              </thead>
              <tbody>
                {filtered.map((l) => {
                  const status = l.potvrda?.status ?? '';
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
                                {busy ? '…' : 'Potvrdi'}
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
                        <td colSpan={6} className="p-0">
                          <LogDetails
                            log={l}
                            busy={busy}
                            onResolve={(d) => resolve(l, d)}
                            onFull={() => setSelected(l)}
                          />
                        </td>
                      </tr>
                    ),
                  ];
                })}
                {filtered.length === 0 && (
                  <tr>
                    <td colSpan={6} className="text-center text-slate-400 py-6">
                      {logs.length === 0
                        ? 'Nemate nijedan dnevnik na potvrdu.'
                        : 'Nema rezultata'}
                    </td>
                  </tr>
                )}
              </tbody>
            </table>
          </div>
        )}
      </section>

      {selected && (
        <WorkLogDetailModal log={selected} onClose={() => setSelected(null)} />
      )}
    </PageShell>
  );
}

/** Hour/parameter fields, in the order they appear on the paper form. */
const PARAM_LABELS: { key: keyof WorkLogParams; label: string; suffix?: string }[] = [
  { key: 'pocetno', label: 'Početno', suffix: 'h' },
  { key: 'zavrsno', label: 'Završno', suffix: 'h' },
  { key: 'ukupno', label: 'Ukupno' },
  { key: 'odrzavanje', label: 'Održavanje', suffix: 'h' },
  { key: 'selLabudicom', label: 'Sel. labudicom', suffix: 'h' },
  { key: 'samohodno', label: 'Samohodno', suffix: 'h' },
  { key: 'visaSila', label: 'Viša sila', suffix: 'h' },
  { key: 'cekanje', label: 'Čekanje', suffix: 'h' },
  { key: 'ostvarenoSati', label: 'Ostvareno sati' },
  { key: 'stroj', label: 'Stroj', suffix: 'h' },
  { key: 'strojar', label: 'Strojar', suffix: 'h' },
];

/**
 * The whole log laid out under its row, so the confirmer can decide without
 * opening anything: opis rada, sve sate i parametre, gorivo. Maziva and the
 * edit trail sit behind "Sve detalje" — rarely what the decision turns on.
 */
function LogDetails({
  log,
  busy,
  onResolve,
  onFull,
}: {
  log: WorkLog;
  busy: boolean;
  onResolve: (decision: 'approved' | 'denied') => void;
  onFull: () => void;
}) {
  const status = log.potvrda?.status ?? '';
  const tankirano = log.gorivo?.tankirano ?? false;

  return (
    <div className="border-t border-slate-200 p-4 space-y-4 text-sm">
      {log.opisUcinak || log.opisRezija ? (
        <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
          {log.opisUcinak && (
            <div>
              <div className="label">Opis rada u učinku</div>
              <p className="text-slate-700 whitespace-pre-wrap">{log.opisUcinak}</p>
            </div>
          )}
          {log.opisRezija && (
            <div>
              <div className="label">Opis rada u režiji</div>
              <p className="text-slate-700 whitespace-pre-wrap">{log.opisRezija}</p>
            </div>
          )}
        </div>
      ) : (
        <p className="text-slate-400">Opis rada nije unesen.</p>
      )}

      <div>
        <div className="label">Sati i parametri</div>
        <div className="grid grid-cols-2 sm:grid-cols-3 lg:grid-cols-4 gap-x-6">
          {PARAM_LABELS.map(({ key, label, suffix }) => {
            const v = log.params?.[key];
            return (
              <div
                key={key}
                className="flex justify-between gap-3 py-1 border-b border-slate-200"
              >
                <span className="text-slate-500">{label}</span>
                <span className="text-slate-900 font-medium">
                  {v === undefined || v === null
                    ? '—'
                    : `${v}${suffix ? ` ${suffix}` : ''}`}
                </span>
              </div>
            );
          })}
        </div>
        {log.params?.razlog && (
          <p className="mt-2">
            <span className="text-slate-500">Razlog: </span>
            <span className="text-slate-900">{log.params.razlog}</span>
          </p>
        )}
      </div>

      <div>
        <div className="label">Gorivo</div>
        {tankirano ? (
          <div className="grid grid-cols-2 sm:grid-cols-4 gap-x-6">
            <Field label="Litara" value={log.gorivo?.litara === undefined ? '—' : `${log.gorivo.litara} l`} />
            <Field label="M.B." value={log.gorivo?.mb === undefined ? '—' : String(log.gorivo.mb)} />
            <Field label="Ovjera tankiranja" value={log.gorivo?.ovjeraTankiranjaName ?? '—'} />
            <Field
              label="Status ovjere"
              value={OVJERA_STATUS_LABEL[log.gorivo?.ovjeraStatus ?? ''] ?? '—'}
            />
          </div>
        ) : (
          <p className="text-slate-500">Nije tankirano.</p>
        )}
      </div>

      <div className="flex flex-wrap items-center gap-2 pt-1">
        {status === 'pending' ? (
          <>
            <button
              onClick={() => onResolve('approved')}
              disabled={busy}
              className="btn-primary disabled:opacity-50"
            >
              {busy ? 'Spremanje…' : 'Potvrdi'}
            </button>
            <button
              onClick={() => onResolve('denied')}
              disabled={busy}
              className="btn-danger disabled:opacity-50"
            >
              Odbij
            </button>
          </>
        ) : (
          // A resolved decision is final — the row stays readable, but there is
          // nothing left to act on until the author edits and re-submits.
          <p className="text-slate-500">
            {status === 'approved' ? 'Dnevnik je potvrđen' : 'Dnevnik je odbijen'}
            {log.potvrda?.resolvedAt
              ? ` ${formatDateHr(log.potvrda.resolvedAt.slice(0, 10))}.`
              : '.'}
          </p>
        )}
        <button onClick={onFull} className="btn-secondary">
          Sve detalje (maziva, izmjene)
        </button>
      </div>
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
