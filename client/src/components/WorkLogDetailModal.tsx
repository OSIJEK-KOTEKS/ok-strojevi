import { WorkLog, WorkLogParams } from '../api/types';
import { EditHistory } from './EditHistory';
import { formatDateHr } from './DatePicker';
import { printWorkLog } from '../utils/printWorkLog';
import { PRINT_LABEL } from '../lib/native';

const MAZIVA_LABELS: Record<string, string> = {
  motUlje: 'Mot. ulje',
  hidraol: 'Hidraol',
  at: 'AT',
  ostalo: 'Ostalo',
};

/** Shared by the fueling ovjera and the work-log potvrda — same three states. */
export const OVJERA_STATUS_LABEL: Record<string, string> = {
  pending: 'Na čekanju',
  approved: 'Odobreno',
  denied: 'Odbijeno',
};

/** Tailwind classes for a status badge, keyed by the same three states. */
export const OVJERA_STATUS_BADGE: Record<string, string> = {
  pending: 'badge bg-amber-100 text-amber-800',
  approved: 'badge bg-green-100 text-green-800',
  denied: 'badge bg-red-100 text-red-800',
};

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

export function WorkLogDetailModal({
  log,
  onClose,
}: {
  log: WorkLog;
  onClose: () => void;
}) {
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
          <div className="flex gap-2">
            <button onClick={() => printWorkLog(log)} className="btn-secondary btn-sm">
              {PRINT_LABEL}
            </button>
            <button onClick={onClose} className="btn-secondary btn-sm">
              Zatvori
            </button>
          </div>
        </div>

        <div className="text-sm">
          <DetailRow label="Datum" value={formatDateHr(log.date)} />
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

        <EditHistory history={log.history} />
      </div>
    </div>
  );
}
