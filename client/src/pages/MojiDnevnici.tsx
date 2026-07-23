import { useEffect, useMemo, useState } from 'react';
import { useLocation, useNavigate } from 'react-router-dom';
import { apiFetch } from '../api/client';
import { toErrorMessage } from '../api/errors';
import { WorkLog } from '../api/types';
import { PageShell } from '../components/PageShell';
import { DatePicker, formatDateHr } from '../components/DatePicker';
import {
  WorkLogDetailModal,
  OVJERA_STATUS_LABEL,
  OVJERA_STATUS_BADGE,
} from '../components/WorkLogDetailModal';
import { OdobrioTocenje } from '../components/OdobrioTocenje';
import { OdbijeniDnevnici } from '../components/OdbijeniDnevnici';
import { fmtSati } from '../utils/format';
import { isRejected } from '../utils/workLog';

/**
 * A user's own work-log submissions. The list comes from `/worklogs/mine`,
 * which the server scopes to `createdBy`, so other people's logs are never
 * fetched — this page cannot show them even if it wanted to.
 */
export function MojiDnevnici() {
  const navigate = useNavigate();
  const location = useLocation();
  // Confirmation handed over by the form on submit/edit. Cleared from history
  // right away so a reload or a Back doesn't resurrect a stale message.
  const [flash, setFlash] = useState<string | null>(
    (location.state as { flash?: string } | null)?.flash ?? null
  );
  useEffect(() => {
    if (location.state) navigate(location.pathname, { replace: true, state: null });
    // Runs once: by the next render the state is already gone.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);
  const [logs, setLogs] = useState<WorkLog[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [filter, setFilter] = useState('');
  const [dateFilter, setDateFilter] = useState('');
  const [selected, setSelected] = useState<WorkLog | null>(null);

  useEffect(() => {
    apiFetch<{ logs: WorkLog[] }>('/worklogs/mine')
      .then((res) => setLogs(res.logs))
      .catch((err) => setError(toErrorMessage(err, 'Greška pri učitavanju dnevnika')))
      .finally(() => setLoading(false));
  }, []);

  const filtered = useMemo(() => {
    const q = filter.trim().toLowerCase();
    return logs.filter(
      (l) =>
        (dateFilter === '' || l.date === dateFilter) &&
        [l.machineName, l.machineInv, l.siteCode, l.siteName, l.date].some((s) =>
          s.toLowerCase().includes(q)
        )
    );
  }, [logs, filter, dateFilter]);

  const anyFilterActive = filter !== '' || dateFilter !== '';

  // Rejected logs are shown in full at the top regardless of the filters — a
  // filtered-out rejection would be a warning the author never sees.
  const rejected = useMemo(() => logs.filter(isRejected), [logs]);

  return (
    <PageShell title="Moji dnevnici rada" error={error}>
      {flash && (
        <div className="flex items-start justify-between gap-4 rounded-md border border-green-200 bg-green-50 px-4 py-3 text-sm text-green-800">
          <span>{flash}</span>
          <button
            onClick={() => setFlash(null)}
            aria-label="Zatvori obavijest"
            className="text-green-700 hover:text-green-900 leading-none"
          >
            ×
          </button>
        </div>
      )}

      <OdbijeniDnevnici
        logs={rejected}
        onOpen={(l) => navigate(`/dnevnik-rada-stroja/${l._id}`)}
      />

      <section className="card p-4 space-y-3">
        <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
          <div>
            <label className="label">Datum</label>
            <DatePicker value={dateFilter} onChange={setDateFilter} allowClear />
          </div>
          <div>
            <label className="label">Pretraga</label>
            <div className="flex items-center gap-3">
              <input
                placeholder="Stroj, gradilište, datum…"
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
                  <th className="w-24">Stroj (h)</th>
                  <th className="w-24">Strojar (h)</th>
                  <th className="w-20">Točio</th>
                  <th>Odobrio točenje</th>
                  <th className="w-32">Potvrda</th>
                  <th>Odobrio</th>
                  <th className="w-44">Akcije</th>
                </tr>
              </thead>
              <tbody>
                {filtered.map((l) => {
                  const status = l.potvrda?.status ?? '';
                  // Only a resolved confirmation names someone: while it is still
                  // pending, nobody has approved it yet.
                  const odobrio =
                    status === 'approved' ? l.potvrda?.potvrdioName ?? '—' : '—';
                  const tocio = l.gorivo?.tankirano ?? false;
                  return (
                    <tr
                      key={l._id}
                      className={isRejected(l) ? 'bg-red-50' : undefined}
                    >
                      <td className="text-slate-700">{formatDateHr(l.date)}</td>
                      <td className="font-medium text-slate-900">
                        {l.machineName}{' '}
                        <span className="text-slate-400 font-normal">
                          ({l.machineInv})
                        </span>
                      </td>
                      <td className="text-slate-700">
                        {l.siteCode} — {l.siteName}
                      </td>
                      <td className="text-slate-700">{fmtSati(l.params?.stroj)}</td>
                      <td className="text-slate-700">{fmtSati(l.params?.strojar)}</td>
                      <td>
                        {tocio ? (
                          <span className="badge bg-green-100 text-green-800">Da</span>
                        ) : (
                          <span className="badge bg-slate-100 text-slate-600">Ne</span>
                        )}
                      </td>
                      <td>
                        <OdobrioTocenje log={l} />
                      </td>
                      <td>
                        <span className={OVJERA_STATUS_BADGE[status] ?? 'badge'}>
                          {OVJERA_STATUS_LABEL[status] ?? '—'}
                        </span>
                      </td>
                      <td className="text-slate-700">{odobrio}</td>
                      <td>
                        <div className="flex gap-2">
                          <button
                            onClick={() => setSelected(l)}
                            className="btn-secondary btn-sm"
                          >
                            Detalji
                          </button>
                          <button
                            onClick={() => navigate(`/dnevnik-rada-stroja/${l._id}`)}
                            className="btn-secondary btn-sm"
                          >
                            Uredi
                          </button>
                        </div>
                      </td>
                    </tr>
                  );
                })}
                {filtered.length === 0 && (
                  <tr>
                    <td colSpan={10} className="text-center text-slate-400 py-6">
                      {logs.length === 0
                        ? 'Niste predali nijedan dnevnik.'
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
