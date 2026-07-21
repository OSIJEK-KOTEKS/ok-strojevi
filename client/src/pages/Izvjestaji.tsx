import { useEffect, useMemo, useState } from 'react';
import { apiFetch } from '../api/client';
import { toErrorMessage } from '../api/errors';
import { WorkLog } from '../api/types';
import { PageShell } from '../components/PageShell';
import { DatePicker, formatDateHr } from '../components/DatePicker';
import { MultiSelect } from '../components/MultiSelect';
import {
  OVJERA_STATUS_LABEL,
  OVJERA_STATUS_BADGE,
} from '../components/WorkLogDetailModal';
import { fmtSati } from '../utils/format';
import {
  ReportCriterion,
  downloadReportCsv,
  printReport,
  round2,
  sumReport,
} from '../utils/printReport';

/** Options as [value, label], sorted for display, deduped by the given key. */
function optionsFrom(
  logs: WorkLog[],
  key: (l: WorkLog) => string,
  label: (l: WorkLog) => string
): [string, string][] {
  const map = new Map<string, string>();
  logs.forEach((l) => map.set(key(l), label(l)));
  return [...map.entries()].sort((a, b) => a[1].localeCompare(b[1], 'hr'));
}

/**
 * Ad-hoc reporting over the work logs: pick a date range and any combination of
 * users, machines and sites, then read the result on screen, print it with the
 * company letterhead, or take it into Excel.
 *
 * Filtering happens in the browser over the admin log list — the same data the
 * Dnevnici rada page already loads — so no report-specific endpoint is needed.
 */
export function Izvjestaji() {
  const [logs, setLogs] = useState<WorkLog[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);

  const [from, setFrom] = useState('');
  const [to, setTo] = useState('');
  const [users, setUsers] = useState<string[]>([]);
  const [machines, setMachines] = useState<string[]>([]);
  const [sites, setSites] = useState<string[]>([]);
  // The report is only rendered once asked for, so a half-set filter never
  // looks like a finished result.
  const [report, setReport] = useState<WorkLog[] | null>(null);

  useEffect(() => {
    apiFetch<{ logs: WorkLog[] }>('/worklogs')
      .then((res) => setLogs(res.logs))
      .catch((err) => setError(toErrorMessage(err, 'Greška pri učitavanju dnevnika')))
      .finally(() => setLoading(false));
  }, []);

  const userOptions = useMemo(
    () => optionsFrom(logs, (l) => l.createdByName, (l) => l.createdByName),
    [logs]
  );
  const machineOptions = useMemo(
    () =>
      optionsFrom(logs, (l) => l.machineInv, (l) => `${l.machineName} (${l.machineInv})`),
    [logs]
  );
  const siteOptions = useMemo(
    () => optionsFrom(logs, (l) => l.siteCode, (l) => `${l.siteCode} — ${l.siteName}`),
    [logs]
  );

  const rangeInvalid = from !== '' && to !== '' && from > to;

  function matches(l: WorkLog): boolean {
    return (
      (from === '' || l.date >= from) &&
      (to === '' || l.date <= to) &&
      // An empty selection means "all", so an untouched filter never excludes.
      (users.length === 0 || users.includes(l.createdByName)) &&
      (machines.length === 0 || machines.includes(l.machineInv)) &&
      (sites.length === 0 || sites.includes(l.siteCode))
    );
  }

  function generate() {
    if (rangeInvalid) return;
    setReport(
      logs.filter(matches).sort((a, b) => a.date.localeCompare(b.date))
    );
  }

  function reset() {
    setFrom('');
    setTo('');
    setUsers([]);
    setMachines([]);
    setSites([]);
    setReport(null);
  }

  /** What the report was run for — printed and exported alongside the numbers. */
  const criteria: ReportCriterion[] = useMemo(() => {
    const label = (picked: string[], options: [string, string][], all: string) =>
      picked.length === 0
        ? all
        : picked
            .map((k) => options.find(([key]) => key === k)?.[1] ?? k)
            .join(', ');
    return [
      [
        'Razdoblje',
        from === '' && to === ''
          ? 'Sva razdoblja'
          : `${from ? formatDateHr(from) : '…'} – ${to ? formatDateHr(to) : '…'}`,
      ],
      ['Korisnici', label(users, userOptions, 'Svi korisnici')],
      ['Strojevi', label(machines, machineOptions, 'Svi strojevi')],
      ['Gradilišta', label(sites, siteOptions, 'Sva gradilišta')],
      ['Izrađeno', formatDateHr(new Date().toISOString().slice(0, 10))],
    ];
  }, [from, to, users, machines, sites, userOptions, machineOptions, siteOptions]);

  const totals = useMemo(() => (report ? sumReport(report) : null), [report]);

  return (
    <PageShell title="Izvještaji" error={error}>
      <section className="card p-4 space-y-3">
        <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-3">
          <div>
            <label className="label">Datum od</label>
            <DatePicker value={from} onChange={setFrom} allowClear />
          </div>
          <div>
            <label className="label">Datum do</label>
            <DatePicker value={to} onChange={setTo} allowClear />
          </div>
          <div>
            <label className="label">Korisnici</label>
            <MultiSelect
              options={userOptions}
              value={users}
              onChange={setUsers}
              allLabel="Svi korisnici"
            />
          </div>
          <div>
            <label className="label">Strojevi</label>
            <MultiSelect
              options={machineOptions}
              value={machines}
              onChange={setMachines}
              allLabel="Svi strojevi"
            />
          </div>
          <div className="sm:col-span-2">
            <label className="label">Gradilišta</label>
            <MultiSelect
              options={siteOptions}
              value={sites}
              onChange={setSites}
              allLabel="Sva gradilišta"
            />
          </div>
        </div>

        {rangeInvalid && (
          <p className="text-sm text-red-700">
            „Datum od” je nakon „Datum do”.
          </p>
        )}

        <div className="flex flex-wrap gap-2">
          <button
            onClick={generate}
            disabled={loading || rangeInvalid}
            className="btn-primary disabled:opacity-50"
          >
            {loading ? 'Učitavanje…' : 'Generiraj izvještaj'}
          </button>
          <button onClick={reset} className="btn-secondary">
            Poništi
          </button>
        </div>
      </section>

      {report && (
        <section className="card overflow-hidden">
          <div className="flex flex-wrap items-center justify-between gap-2 p-4 border-b border-slate-200">
            <h2>
              Rezultat: {report.length}{' '}
              {report.length === 1 ? 'dnevnik' : 'dnevnika'}
            </h2>
            <div className="flex gap-2">
              <button
                onClick={() => printReport(report, criteria)}
                disabled={report.length === 0}
                className="btn-secondary btn-sm disabled:opacity-50"
              >
                Ispiši / PDF
              </button>
              <button
                onClick={() => downloadReportCsv(report, criteria)}
                disabled={report.length === 0}
                className="btn-secondary btn-sm disabled:opacity-50"
              >
                Preuzmi CSV
              </button>
            </div>
          </div>

          {report.length === 0 ? (
            <p className="p-6 text-center text-slate-400">
              Nema dnevnika koji odgovaraju odabranim kriterijima.
            </p>
          ) : (
            <div className="overflow-x-auto">
              <table className="table">
                <thead>
                  <tr>
                    <th className="w-32">Datum</th>
                    <th>Stroj</th>
                    <th>Gradilište</th>
                    <th>Korisnik</th>
                    <th className="w-24">Ukupno</th>
                    <th className="w-24">Stroj (h)</th>
                    <th className="w-24">Strojar (h)</th>
                    <th className="w-28">Ostvareno</th>
                    <th className="w-24">Gorivo</th>
                    <th className="w-32">Potvrda</th>
                  </tr>
                </thead>
                <tbody>
                  {report.map((l) => {
                    const status = l.potvrda?.status ?? '';
                    return (
                      <tr key={l._id}>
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
                        <td className="text-slate-700">{l.createdByName}</td>
                        <td className="text-slate-700">
                          {l.params?.ukupno ?? '—'}
                        </td>
                        <td className="text-slate-700">{fmtSati(l.params?.stroj)}</td>
                        <td className="text-slate-700">{fmtSati(l.params?.strojar)}</td>
                        <td className="text-slate-700">
                          {l.params?.ostvarenoSati ?? '—'}
                        </td>
                        <td className="text-slate-700">
                          {l.gorivo?.tankirano && l.gorivo.litara !== undefined
                            ? `${l.gorivo.litara} l`
                            : '—'}
                        </td>
                        <td>
                          <span className={OVJERA_STATUS_BADGE[status] ?? 'badge'}>
                            {OVJERA_STATUS_LABEL[status] ?? '—'}
                          </span>
                        </td>
                      </tr>
                    );
                  })}
                </tbody>
                {totals && (
                  <tfoot>
                    <tr className="bg-slate-50 font-semibold text-slate-900">
                      <td colSpan={4}>Ukupno</td>
                      <td>{round2(totals.ukupno)}</td>
                      <td>{round2(totals.stroj)} h</td>
                      <td>{round2(totals.strojar)} h</td>
                      <td>{round2(totals.ostvareno)}</td>
                      <td>{round2(totals.litara)} l</td>
                      <td />
                    </tr>
                  </tfoot>
                )}
              </table>
            </div>
          )}
        </section>
      )}
    </PageShell>
  );
}
