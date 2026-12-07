import { useEffect, useMemo, useState } from 'react';
import { apiFetch } from '../api/client';
import { toErrorMessage } from '../api/errors';
import { ManagedUser, WorkLog } from '../api/types';
import { PageShell } from '../components/PageShell';
import { DatePicker, formatDateHr } from '../components/DatePicker';
import { MultiSelect } from '../components/MultiSelect';
import {
  OVJERA_STATUS_LABEL,
  OVJERA_STATUS_BADGE,
} from '../components/WorkLogDetailModal';
import { OdobrioTocenje } from '../components/OdobrioTocenje';
import { fmtSati } from '../utils/format';
import { isFullyConfirmed } from '../utils/workLog';
import {
  ReportCriterion,
  ReportGroup,
  downloadReportCsv,
  printReport,
  round2,
  sumReport,
} from '../utils/printReport';
import { PRINT_LABEL } from '../lib/native';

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
  // On by default: a report is normally wanted for signed-off work only.
  const [onlyConfirmed, setOnlyConfirmed] = useState(true);
  // Split the result into one block per machine/site pair instead of one flat list.
  const [byMachineSite, setByMachineSite] = useState(false);
  // The report is only rendered once asked for, so a half-set filter never
  // looks like a finished result.
  const [report, setReport] = useState<ReportGroup[] | null>(null);

  // Current names, keyed by user id. A log stores the author's name as it was
  // when filed, so a renamed user would otherwise be listed under the old name
  // — and twice, if some of their logs predate the rename.
  const [names, setNames] = useState<Map<string, string>>(new Map());

  useEffect(() => {
    Promise.all([
      apiFetch<{ logs: WorkLog[] }>('/worklogs'),
      apiFetch<{ users: ManagedUser[] }>('/users'),
    ])
      .then(([logRes, userRes]) => {
        setLogs(logRes.logs);
        setNames(new Map(userRes.users.map((u) => [u._id, u.name])));
      })
      .catch((err) => setError(toErrorMessage(err, 'Greška pri učitavanju dnevnika')))
      .finally(() => setLoading(false));
  }, []);

  const userOptions = useMemo(
    () =>
      optionsFrom(
        logs,
        (l) => l.createdBy,
        // Falls back to the stored name for an author who has since been deleted.
        (l) => names.get(l.createdBy) ?? l.createdByName
      ),
    [logs, names]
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

  /** Everything except the confirmation toggle — reused for its live count. */
  const preselected = useMemo(
    () =>
      logs.filter(
        (l) =>
          (from === '' || l.date >= from) &&
          (to === '' || l.date <= to) &&
          // An empty selection means "all", so an untouched filter never excludes.
          (users.length === 0 || users.includes(l.createdBy)) &&
          (machines.length === 0 || machines.includes(l.machineInv)) &&
          (sites.length === 0 || sites.includes(l.siteCode))
      ),
    [logs, from, to, users, machines, sites]
  );

  const confirmedCount = useMemo(
    () => preselected.filter(isFullyConfirmed).length,
    [preselected]
  );

  function generate() {
    if (rangeInvalid) return;

    const rows = [...(onlyConfirmed ? preselected.filter(isFullyConfirmed) : preselected)]
      .sort((a, b) => a.date.localeCompare(b.date))
      // Report under the author's current name — on screen, on paper and in
      // the CSV alike, all of which read `createdByName`.
      .map((l) => ({ ...l, createdByName: names.get(l.createdBy) ?? l.createdByName }));

    if (!byMachineSite) {
      setReport([{ title: '', logs: rows }]);
      return;
    }

    // One block per machine/site pair, machines in the outer loop so a machine's
    // sites stay together. Pairs with no logs are skipped rather than printed
    // empty. Order follows the (alphabetical) option lists, not click order.
    const pick = (opts: [string, string][], chosen: string[]) =>
      opts.filter(([k]) => chosen.length === 0 || chosen.includes(k));

    const groups: ReportGroup[] = [];
    for (const [inv, machineLabel] of pick(machineOptions, machines)) {
      for (const [code, siteLabel] of pick(siteOptions, sites)) {
        const logs = rows.filter((l) => l.machineInv === inv && l.siteCode === code);
        if (logs.length > 0) groups.push({ title: `${machineLabel} — ${siteLabel}`, logs });
      }
    }
    setReport(groups);
  }

  function reset() {
    setFrom('');
    setTo('');
    setUsers([]);
    setMachines([]);
    setSites([]);
    setOnlyConfirmed(true);
    setByMachineSite(false);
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
      ['Strojari', label(users, userOptions, 'Svi strojari')],
      ['Strojevi', label(machines, machineOptions, 'Svi strojevi')],
      ['Gradilišta', label(sites, siteOptions, 'Sva gradilišta')],
      [
        'Obuhvat',
        onlyConfirmed
          ? 'Samo dnevnici s obje potvrde (rad i točenje)'
          : 'Svi dnevnici bez obzira na potvrde',
      ],
      [
        'Prikaz',
        byMachineSite ? 'Po stroju po gradilištu' : 'Jedinstvena tablica',
      ],
      ['Izrađeno', formatDateHr(new Date().toISOString().slice(0, 10))],
    ];
  }, [
    from,
    to,
    users,
    machines,
    sites,
    onlyConfirmed,
    byMachineSite,
    userOptions,
    machineOptions,
    siteOptions,
  ]);

  const rowCount = useMemo(
    () => (report ? report.reduce((a, g) => a + g.logs.length, 0) : 0),
    [report]
  );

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
            <label className="label">Strojari</label>
            <MultiSelect
              options={userOptions}
              value={users}
              onChange={setUsers}
              allLabel="Svi strojari"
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

        <label className="flex items-center gap-2 text-sm text-slate-700 cursor-pointer select-none">
          <input
            type="checkbox"
            checked={onlyConfirmed}
            onChange={(e) => setOnlyConfirmed(e.target.checked)}
            className="h-4 w-4 rounded border-slate-300 text-blue-600 focus:ring-blue-500"
          />
          Samo dnevnici s obje potvrde (rad i točenje)
          <span className="text-slate-400">({confirmedCount})</span>
        </label>

        <label className="flex items-center gap-2 text-sm text-slate-700 cursor-pointer select-none">
          <input
            type="checkbox"
            checked={byMachineSite}
            onChange={(e) => setByMachineSite(e.target.checked)}
            className="h-4 w-4 rounded border-slate-300 text-blue-600 focus:ring-blue-500"
          />
          Cjeloviti izvještaj po stroju po gradilištu
          <span className="text-slate-400">
            (zaseban dio i zbroj za svaki stroj na svakom gradilištu)
          </span>
        </label>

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
              Rezultat: {rowCount} {rowCount === 1 ? 'dnevnik' : 'dnevnika'}
              {report.length > 1 && (
                <span className="text-slate-500 font-normal"> u {report.length} dijela</span>
              )}
            </h2>
            <div className="flex gap-2">
              <button
                onClick={() => printReport(report, criteria)}
                disabled={rowCount === 0}
                className="btn-secondary btn-sm disabled:opacity-50"
              >
                {PRINT_LABEL}
              </button>
              <button
                onClick={() => downloadReportCsv(report, criteria)}
                disabled={rowCount === 0}
                className="btn-secondary btn-sm disabled:opacity-50"
              >
                Preuzmi CSV
              </button>
            </div>
          </div>

          {rowCount === 0 ? (
            <p className="p-6 text-center text-slate-400">
              Nema dnevnika koji odgovaraju odabranim kriterijima.
            </p>
          ) : (
            report.map((g) => (
              <div key={g.title || 'all'}>
                {g.title && (
                  <h3 className="px-4 pt-4 pb-2 font-semibold text-slate-900">
                    {g.title}
                  </h3>
                )}
                <div className="overflow-x-auto">
                  <ReportTable logs={g.logs} label="Ukupno" />
                </div>
              </div>
            ))
          )}

          {/* With one block its totals already are the grand total. */}
          {report.length > 1 && (
            <div className="border-t-2 border-slate-300">
              <h3 className="px-4 pt-4 pb-2 font-semibold text-slate-900">Sveukupno</h3>
              <div className="overflow-x-auto">
                <ReportTable logs={report.flatMap((g) => g.logs)} label="Sveukupno" totalsOnly />
              </div>
            </div>
          )}
        </section>
      )}
    </PageShell>
  );
}

/** One block's rows and its totals; `totalsOnly` renders just the summary line. */
function ReportTable({
  logs,
  label,
  totalsOnly,
}: {
  logs: WorkLog[];
  label: string;
  totalsOnly?: boolean;
}) {
  const totals = sumReport(logs);
  return (
    <table className="table">
      <thead>
        <tr>
          <th className="w-32">Datum</th>
          <th>Stroj</th>
          <th>Gradilište</th>
          <th>Korisnik</th>
          <th className="w-24">Početno</th>
          <th className="w-24">Završno</th>
          <th className="w-24">Stroj (h)</th>
          <th className="w-24">Strojar (h)</th>
          <th className="w-28">Ostvareno sati</th>
          <th className="w-24">Gorivo</th>
          <th>Odobrio točenje</th>
          <th className="w-32">Potvrda</th>
          <th>Odobrio</th>
        </tr>
      </thead>
      {!totalsOnly && (
        <tbody>
          {logs.map((l) => {
            const status = l.potvrda?.status ?? '';
            return (
              <tr key={l._id}>
                <td className="text-slate-700">{formatDateHr(l.date)}</td>
                <td className="font-medium text-slate-900">
                  {l.machineName}{' '}
                  <span className="text-slate-400 font-normal">({l.machineInv})</span>
                </td>
                <td className="text-slate-700">
                  {l.siteCode} — {l.siteName}
                </td>
                <td className="text-slate-700">{l.createdByName}</td>
                <td className="text-slate-700">{fmtSati(l.params?.pocetno)}</td>
                <td className="text-slate-700">{fmtSati(l.params?.zavrsno)}</td>
                <td className="text-slate-700">{fmtSati(l.params?.stroj)}</td>
                <td className="text-slate-700">{fmtSati(l.params?.strojar)}</td>
                <td className="text-slate-700">{l.params?.ostvarenoSati ?? '—'}</td>
                <td className="text-slate-700">
                  {l.gorivo?.tankirano && l.gorivo.litara !== undefined
                    ? `${l.gorivo.litara} l`
                    : '—'}
                </td>
                <td>
                  <OdobrioTocenje log={l} />
                </td>
                <td>
                  <span className={OVJERA_STATUS_BADGE[status] ?? 'badge'}>
                    {OVJERA_STATUS_LABEL[status] ?? '—'}
                  </span>
                </td>
                {/* Only a confirmed log names anyone — while it is pending or
                    denied, nobody has signed it off. */}
                <td className="text-slate-700">
                  {status === 'approved' ? l.potvrda?.potvrdioName ?? '—' : '—'}
                </td>
              </tr>
            );
          })}
        </tbody>
      )}
      <tfoot>
        <tr className="bg-slate-50 font-semibold text-slate-900">
          {/* Početno/Završno are counter readings — a sum of them would be
              meaningless, so they stay blank. */}
          <td colSpan={6}>
            {label} ({totals.count} {totals.count === 1 ? 'dnevnik' : 'dnevnika'})
          </td>
          <td>{round2(totals.stroj)} h</td>
          <td>{round2(totals.strojar)} h</td>
          <td>{round2(totals.ostvareno)}</td>
          <td>{round2(totals.litara)} l</td>
          <td colSpan={3} />
        </tr>
      </tfoot>
    </table>
  );
}
