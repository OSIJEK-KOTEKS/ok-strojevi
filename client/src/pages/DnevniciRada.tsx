import { useEffect, useMemo, useState } from 'react';
import { apiFetch } from '../api/client';
import { toErrorMessage } from '../api/errors';
import { ManagedUser, WorkLog } from '../api/types';
import { PageShell } from '../components/PageShell';
import { DatePicker, formatDateHr } from '../components/DatePicker';
import {
  WorkLogDetailModal,
  OVJERA_STATUS_LABEL,
  OVJERA_STATUS_BADGE,
} from '../components/WorkLogDetailModal';
import { OdobrioTocenje } from '../components/OdobrioTocenje';
import { fmtSati } from '../utils/format';
import { isFullyConfirmed, isPending } from '../utils/workLog';
import { useAuth } from '../auth/AuthContext';

export function DnevniciRada() {
  const { user } = useAuth();
  const canDelete = user?.role === 'superadmin';
  const [logs, setLogs] = useState<WorkLog[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [filter, setFilter] = useState('');
  const [dateFilter, setDateFilter] = useState('');
  const [machineFilter, setMachineFilter] = useState('');
  const [siteFilter, setSiteFilter] = useState('');
  // "Both confirmations" = the work log confirmed *and* the fueling verified.
  // A log with no fueling has no second signature, so it is excluded. On by
  // default; untick it to see everything, including pending and denied logs.
  const [onlyConfirmed, setOnlyConfirmed] = useState(true);
  // The opposite view: logs still waiting on a signature. Off by default.
  const [onlyPending, setOnlyPending] = useState(false);
  const [selected, setSelected] = useState<WorkLog | null>(null);
  const [deletingId, setDeletingId] = useState<string | null>(null);

  useEffect(() => {
    // A log stores the author's name as it was when filed, so a renamed user
    // would show under the old name. Resolve each log to the current name once,
    // here, and the table, the search and the detail modal all follow.
    Promise.all([
      apiFetch<{ logs: WorkLog[] }>('/worklogs'),
      apiFetch<{ users: ManagedUser[] }>('/users'),
    ])
      .then(([logRes, userRes]) => {
        const names = new Map(userRes.users.map((u) => [u._id, u.name]));
        setLogs(
          logRes.logs.map((l) => ({
            ...l,
            // Falls back to the stored name for a since-deleted author.
            createdByName: names.get(l.createdBy) ?? l.createdByName,
          }))
        );
      })
      .catch((err) => setError(toErrorMessage(err, 'Greška pri učitavanju dnevnika')))
      .finally(() => setLoading(false));
  }, []);

  async function onDelete(l: WorkLog) {
    if (
      !confirm(
        `Obrisati dnevnik za ${l.machineName} (${l.date}, ${l.siteName})? Ova radnja je nepovratna.`
      )
    )
      return;
    setError(null);
    setDeletingId(l._id);
    try {
      await apiFetch(`/worklogs/${l._id}`, { method: 'DELETE' });
      setLogs((prev) => prev.filter((x) => x._id !== l._id));
    } catch (err) {
      setError(toErrorMessage(err, 'Greška pri brisanju dnevnika'));
    } finally {
      setDeletingId(null);
    }
  }

  // Unique machines/sites present in the loaded logs, for the dropdown filters.
  // Keyed by the naturally-unique inventory number / site code.
  const machineOptions = useMemo(() => {
    const map = new Map<string, string>();
    logs.forEach((l) => map.set(l.machineInv, `${l.machineName} (${l.machineInv})`));
    return [...map.entries()].sort((a, b) => a[1].localeCompare(b[1], 'hr'));
  }, [logs]);

  const siteOptions = useMemo(() => {
    const map = new Map<string, string>();
    logs.forEach((l) => map.set(l.siteCode, `${l.siteCode} — ${l.siteName}`));
    return [...map.entries()].sort((a, b) => a[1].localeCompare(b[1], 'hr'));
  }, [logs]);

  const filtered = useMemo(() => {
    const q = filter.trim().toLowerCase();
    return logs.filter(
      (l) =>
        (dateFilter === '' || l.date === dateFilter) &&
        (machineFilter === '' || l.machineInv === machineFilter) &&
        (siteFilter === '' || l.siteCode === siteFilter) &&
        (!onlyConfirmed || isFullyConfirmed(l)) &&
        (!onlyPending || isPending(l)) &&
        [l.date, l.machineName, l.machineInv, l.siteCode, l.siteName, l.createdByName]
          .some((s) => s.toLowerCase().includes(q))
    );
  }, [logs, filter, dateFilter, machineFilter, siteFilter, onlyConfirmed, onlyPending]);

  const fullyConfirmedCount = useMemo(
    () => logs.filter(isFullyConfirmed).length,
    [logs]
  );

  const pendingCount = useMemo(() => logs.filter(isPending).length, [logs]);

  // The confirmation toggle is left out: it is on by default, so counting it
  // would leave "Poništi filtere" permanently on screen.
  const anyFilterActive =
    filter !== '' ||
    dateFilter !== '' ||
    machineFilter !== '' ||
    siteFilter !== '' ||
    onlyPending;

  function clearFilters() {
    setFilter('');
    setDateFilter('');
    setMachineFilter('');
    setSiteFilter('');
    setOnlyConfirmed(true);
    setOnlyPending(false);
  }

  return (
    <PageShell title="Dnevnici rada strojeva" error={error}>
      <section className="card p-4 space-y-3">
          <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-3">
            <div>
              <label className="label">Datum</label>
              <DatePicker value={dateFilter} onChange={setDateFilter} allowClear />
            </div>
            <div>
              <label className="label">Stroj</label>
              <select
                value={machineFilter}
                onChange={(e) => setMachineFilter(e.target.value)}
                className="field"
              >
                <option value="">Svi strojevi</option>
                {machineOptions.map(([inv, label]) => (
                  <option key={inv} value={inv}>
                    {label}
                  </option>
                ))}
              </select>
            </div>
            <div>
              <label className="label">Gradilište</label>
              <select
                value={siteFilter}
                onChange={(e) => setSiteFilter(e.target.value)}
                className="field"
              >
                <option value="">Sva gradilišta</option>
                {siteOptions.map(([code, label]) => (
                  <option key={code} value={code}>
                    {label}
                  </option>
                ))}
              </select>
            </div>
          </div>
          <div className="flex items-center gap-3">
            <input
              placeholder="Pretraga (stroj, gradilište, korisnik, datum)…"
              value={filter}
              onChange={(e) => setFilter(e.target.value)}
              className="field flex-1"
            />
            {anyFilterActive && (
              <button onClick={clearFilters} className="btn-secondary btn-sm shrink-0">
                Poništi filtere
              </button>
            )}
          </div>
          {/* The two are mutually exclusive — a fully confirmed log is by
              definition no longer waiting — so ticking one clears the other
              rather than silently emptying the table. */}
          <label className="flex items-center gap-2 text-sm text-slate-700 cursor-pointer select-none">
            <input
              type="checkbox"
              checked={onlyConfirmed}
              onChange={(e) => {
                setOnlyConfirmed(e.target.checked);
                if (e.target.checked) setOnlyPending(false);
              }}
              className="h-4 w-4 rounded border-slate-300 text-blue-600 focus:ring-blue-500"
            />
            Samo dnevnici s obje potvrde (rad i točenje)
            <span className="text-slate-400">({fullyConfirmedCount})</span>
          </label>
          <label className="flex items-center gap-2 text-sm text-slate-700 cursor-pointer select-none">
            <input
              type="checkbox"
              checked={onlyPending}
              onChange={(e) => {
                setOnlyPending(e.target.checked);
                if (e.target.checked) setOnlyConfirmed(false);
              }}
              className="h-4 w-4 rounded border-slate-300 text-blue-600 focus:ring-blue-500"
            />
            Samo dnevnici koji čekaju potvrdu
            <span className="text-slate-400">({pendingCount})</span>
          </label>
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
                  <th>Korisnik</th>
                  <th className="w-24">Stroj (h)</th>
                  <th className="w-24">Strojar (h)</th>
                  <th className="w-20">Točio</th>
                  <th>Odobrio točenje</th>
                  <th className="w-32">Potvrda</th>
                  <th>Odobrio</th>
                  {/* Details now open by clicking the row, so this column only
                      exists for the superadmin's delete action. */}
                  {canDelete && <th className="w-28">Akcije</th>}
                </tr>
              </thead>
              <tbody>
                {filtered.map((l) => {
                  const status = l.potvrda?.status ?? '';
                  // A name shows only once that person has actually approved —
                  // while it is pending or denied, nobody has signed it off.
                  const odobrio =
                    status === 'approved' ? l.potvrda?.potvrdioName ?? '—' : '—';
                  const tocio = l.gorivo?.tankirano ?? false;
                  return (
                    <tr
                      key={l._id}
                      onClick={() => setSelected(l)}
                      className="cursor-pointer hover:bg-slate-50"
                    >
                      <td className="text-slate-700">{formatDateHr(l.date)}</td>
                      <td className="font-medium text-slate-900">
                        {l.machineName}{' '}
                        <span className="text-slate-400 font-normal">({l.machineInv})</span>
                      </td>
                      <td className="text-slate-700">
                        {l.siteCode} — {l.siteName}
                      </td>
                      <td className="text-slate-700">{l.createdByName}</td>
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
                      {canDelete && (
                        <td>
                          {/* Deleting must not also open the detail modal. */}
                          <div className="flex gap-2" onClick={(e) => e.stopPropagation()}>
                            <button
                              onClick={() => onDelete(l)}
                              disabled={deletingId === l._id}
                              className="btn-danger btn-sm disabled:opacity-40 disabled:cursor-not-allowed"
                            >
                              {deletingId === l._id ? 'Brisanje…' : 'Obriši'}
                            </button>
                          </div>
                        </td>
                      )}
                    </tr>
                  );
                })}
                {filtered.length === 0 && (
                  <tr>
                    <td colSpan={canDelete ? 11 : 10} className="text-center text-slate-400 py-6">
                      Nema dnevnika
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
