import { useEffect, useMemo, useState } from 'react';
import { apiFetch } from '../api/client';
import { toErrorMessage } from '../api/errors';
import { WorkLog, WorkLogParams } from '../api/types';
import { PageShell } from '../components/PageShell';
import { DatePicker } from '../components/DatePicker';
import { useAuth } from '../auth/AuthContext';

const MAZIVA_LABELS: Record<string, string> = {
  motUlje: 'Mot. ulje',
  hidraol: 'Hidraol',
  at: 'AT',
  ostalo: 'Ostalo',
};

const OVJERA_STATUS_LABEL: Record<string, string> = {
  pending: 'Na čekanju',
  approved: 'Odobreno',
  denied: 'Odbijeno',
};

const PARAM_LABELS: { key: keyof WorkLogParams; label: string; suffix?: string }[] = [
  { key: 'pocetno', label: 'Početno' },
  { key: 'zavrsno', label: 'Završno' },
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

function fmt(n?: number): string {
  return n === undefined || n === null ? '—' : String(n);
}

function DetailRow({ label, value }: { label: string; value: string }) {
  return (
    <div className="flex justify-between gap-4 py-1 border-b border-slate-100 last:border-0">
      <span className="text-slate-500">{label}</span>
      <span className="text-slate-900 text-right">{value}</span>
    </div>
  );
}

function WorkLogDetailModal({ log, onClose }: { log: WorkLog; onClose: () => void }) {
  return (
    <div
      className="fixed inset-0 z-50 flex items-start justify-center overflow-y-auto bg-black/40 p-4"
      onMouseDown={onClose}
    >
      <div
        className="card w-full max-w-lg p-5 my-8 space-y-4"
        onMouseDown={(e) => e.stopPropagation()}
      >
        <div className="flex items-start justify-between gap-4">
          <h2>Dnevnik rada stroja</h2>
          <button onClick={onClose} className="btn-secondary btn-sm">
            Zatvori
          </button>
        </div>

        <div className="text-sm">
          <DetailRow label="Datum" value={log.date} />
          <DetailRow label="Stroj" value={`${log.machineName} (${log.machineInv})`} />
          <DetailRow label="Gradilište" value={`${log.siteCode} — ${log.siteName}`} />
          <DetailRow label="Korisnik" value={log.createdByName} />
          <DetailRow
            label="Rad potvrđuje"
            value={log.potvrda?.potvrdioName ?? '—'}
          />
          <DetailRow
            label="Status potvrde"
            value={OVJERA_STATUS_LABEL[log.potvrda?.status ?? ''] ?? '—'}
          />
        </div>

        {(log.opisUcinak || log.opisRezija) && (
          <div className="text-sm space-y-2">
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
        )}

        <div className="text-sm">
          <div className="label">Parametri</div>
          <div className="grid grid-cols-2 gap-x-4">
            {PARAM_LABELS.map(({ key, label, suffix }) => (
              <DetailRow
                key={key}
                label={label}
                value={
                  log.params?.[key] === undefined
                    ? '—'
                    : `${log.params?.[key]}${suffix ? ` ${suffix}` : ''}`
                }
              />
            ))}
          </div>
          {log.params?.razlog && (
            <DetailRow label="Razlog" value={log.params.razlog} />
          )}
        </div>

        <div className="text-sm">
          <div className="label">Gorivo</div>
          <DetailRow
            label="Točeno gorivo"
            value={log.gorivo?.tankirano ? 'Da' : 'Ne'}
          />
          {log.gorivo?.tankirano && (
            <>
              <DetailRow label="M.B." value={fmt(log.gorivo.mb)} />
              <DetailRow
                label="Litara"
                value={
                  log.gorivo.litara === undefined ? '—' : `${log.gorivo.litara} l`
                }
              />
              <DetailRow
                label="Ovjera tankiranja"
                value={log.gorivo.ovjeraTankiranjaName ?? '—'}
              />
              <DetailRow
                label="Status ovjere"
                value={OVJERA_STATUS_LABEL[log.gorivo.ovjeraStatus ?? ''] ?? '—'}
              />
            </>
          )}
        </div>

        <div className="text-sm">
          <div className="label">Maziva (kg)</div>
          <table className="w-full border-collapse">
            <thead>
              <tr className="text-slate-500 text-left">
                <th className="py-1 font-medium">Mazivo</th>
                <th className="py-1 font-medium">Izmjena</th>
                <th className="py-1 font-medium">Dopuna</th>
              </tr>
            </thead>
            <tbody>
              {(['motUlje', 'hidraol', 'at', 'ostalo'] as const).map((k) => (
                <tr key={k} className="border-t border-slate-100">
                  <td className="py-1 text-slate-700">{MAZIVA_LABELS[k]}</td>
                  <td className="py-1">{fmt(log.maziva?.[k]?.izmjena)}</td>
                  <td className="py-1">{fmt(log.maziva?.[k]?.dopuna)}</td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      </div>
    </div>
  );
}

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
  const [selected, setSelected] = useState<WorkLog | null>(null);
  const [deletingId, setDeletingId] = useState<string | null>(null);

  useEffect(() => {
    apiFetch<{ logs: WorkLog[] }>('/worklogs')
      .then((res) => setLogs(res.logs))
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
        [l.date, l.machineName, l.machineInv, l.siteCode, l.siteName, l.createdByName]
          .some((s) => s.toLowerCase().includes(q))
    );
  }, [logs, filter, dateFilter, machineFilter, siteFilter]);

  const anyFilterActive =
    filter !== '' || dateFilter !== '' || machineFilter !== '' || siteFilter !== '';

  function clearFilters() {
    setFilter('');
    setDateFilter('');
    setMachineFilter('');
    setSiteFilter('');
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
                  <th className={canDelete ? 'w-44' : 'w-28'}>Akcije</th>
                </tr>
              </thead>
              <tbody>
                {filtered.map((l) => (
                  <tr key={l._id}>
                    <td className="text-slate-700">{l.date}</td>
                    <td className="font-medium text-slate-900">
                      {l.machineName}{' '}
                      <span className="text-slate-400 font-normal">({l.machineInv})</span>
                    </td>
                    <td className="text-slate-700">
                      {l.siteCode} — {l.siteName}
                    </td>
                    <td className="text-slate-700">{l.createdByName}</td>
                    <td>
                      <div className="flex gap-2">
                        <button
                          onClick={() => setSelected(l)}
                          className="btn-secondary btn-sm"
                        >
                          Detalji
                        </button>
                        {canDelete && (
                          <button
                            onClick={() => onDelete(l)}
                            disabled={deletingId === l._id}
                            className="btn-danger btn-sm disabled:opacity-40 disabled:cursor-not-allowed"
                          >
                            {deletingId === l._id ? 'Brisanje…' : 'Obriši'}
                          </button>
                        )}
                      </div>
                    </td>
                  </tr>
                ))}
                {filtered.length === 0 && (
                  <tr>
                    <td colSpan={5} className="text-center text-slate-400 py-6">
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
