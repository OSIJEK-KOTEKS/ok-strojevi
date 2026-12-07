import { WorkLog, WorkLogParams } from '../api/types';
import { OVJERA_STATUS_LABEL } from '../components/WorkLogDetailModal';
import { formatDateHr, REPORT_HEADER_CSS, reportHeaderHtml } from './reportHeader';
import { printHtml } from '../lib/native';

const MAZIVA_LABELS: Record<string, string> = {
  motUlje: 'Mot. ulje',
  hidraol: 'Hidraol',
  at: 'AT',
  ostalo: 'Ostalo',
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

/** Escape user-supplied text so it can never inject markup into the print window. */
function esc(value: unknown): string {
  if (value === undefined || value === null || value === '') return '—';
  return String(value)
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;');
}

function fmt(n?: number): string {
  return n === undefined || n === null ? '—' : String(n);
}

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

function row(label: string, value: string): string {
  return `<tr><td class="lbl">${esc(label)}</td><td class="val">${value}</td></tr>`;
}

function buildHtml(log: WorkLog): string {
  const meta = [
    row('Stroj', `${esc(log.machineName)} (${esc(log.machineInv)})`),
    row('Gradilište', `${esc(log.siteCode)} — ${esc(log.siteName)}`),
    row('Korisnik', esc(log.createdByName)),
    row('Rad potvrđuje', esc(log.potvrda?.potvrdioName)),
    row('Status potvrde', esc(OVJERA_STATUS_LABEL[log.potvrda?.status ?? ''])),
  ].join('');

  const opis =
    log.opisUcinak || log.opisRezija
      ? `<section>
          <h2>Opis rada</h2>
          ${
            log.opisUcinak
              ? `<div class="opis"><div class="opis-lbl">Opis rada u učinku</div><p>${esc(
                  log.opisUcinak,
                )}</p></div>`
              : ''
          }
          ${
            log.opisRezija
              ? `<div class="opis"><div class="opis-lbl">Opis rada u režiji</div><p>${esc(
                  log.opisRezija,
                )}</p></div>`
              : ''
          }
        </section>`
      : '';

  const params = PARAM_LABELS.map(({ key, label, suffix }) =>
    row(
      label,
      log.params?.[key] === undefined
        ? '—'
        : `${esc(log.params?.[key])}${suffix ? ` ${suffix}` : ''}`,
    ),
  ).join('');
  const razlog = log.params?.razlog ? row('Razlog', esc(log.params.razlog)) : '';

  const gorivoRows = [
    row('Točeno gorivo', log.gorivo?.tankirano ? 'Da' : 'Ne'),
    ...(log.gorivo?.tankirano
      ? [
          row('M.B.', esc(fmt(log.gorivo.mb))),
          row(
            'Litara',
            log.gorivo.litara === undefined ? '—' : `${esc(log.gorivo.litara)} l`,
          ),
          row('Ovjera tankiranja', esc(log.gorivo.ovjeraTankiranjaName)),
          row('Status ovjere', esc(OVJERA_STATUS_LABEL[log.gorivo.ovjeraStatus ?? ''])),
        ]
      : []),
  ].join('');

  const maziva = (['motUlje', 'hidraol', 'at', 'ostalo'] as const)
    .map(
      (k) =>
        `<tr><td>${esc(MAZIVA_LABELS[k])}</td><td>${esc(
          fmt(log.maziva?.[k]?.izmjena),
        )}</td><td>${esc(fmt(log.maziva?.[k]?.dopuna))}</td></tr>`,
    )
    .join('');

  const history =
    log.history && log.history.length > 0
      ? `<section>
          <h2>Povijest izmjena (${log.history.length})</h2>
          ${log.history
            .map(
              (rev) => `<div class="rev">
                <div class="rev-head"><strong>${esc(rev.editedByName)}</strong><span>${esc(
                  formatStamp(rev.editedAt),
                )}</span></div>
                <ul>${rev.changes
                  .map(
                    (c) =>
                      `<li><span class="cf">${esc(c.field)}:</span> <span class="from">${esc(
                        c.from,
                      )}</span> → <span class="to">${esc(c.to)}</span></li>`,
                  )
                  .join('')}</ul>
              </div>`,
            )
            .join('')}
        </section>`
      : `<section><h2>Povijest izmjena</h2><p class="muted">Dnevnik nije mijenjan nakon predaje.</p></section>`;

  return `<!DOCTYPE html>
<html lang="hr">
<head>
<meta charset="utf-8" />
<title>Dnevnik rada stroja — ${esc(log.machineName)} — ${esc(log.date)}</title>
<style>
  * { box-sizing: border-box; }
  body {
    font-family: -apple-system, "Segoe UI", Roboto, Arial, sans-serif;
    color: #0f172a;
    margin: 32px;
    font-size: 13px;
    line-height: 1.4;
  }
  h1 { font-size: 20px; margin: 0 0 4px; }
  .titlebar {
    display: flex;
    justify-content: space-between;
    align-items: flex-start;
    gap: 24px;
    margin-bottom: 20px;
  }
  .datum { font-size: 12px; white-space: nowrap; padding-top: 4px; }
  .sub { color: #64748b; margin: 0; font-size: 12px; }
  section { margin-bottom: 18px; page-break-inside: avoid; }
  h2 {
    font-size: 13px;
    text-transform: uppercase;
    letter-spacing: 0.04em;
    color: #475569;
    border-bottom: 1px solid #e2e8f0;
    padding-bottom: 4px;
    margin: 0 0 8px;
  }
  table { width: 100%; border-collapse: collapse; }
  td, th { padding: 4px 0; vertical-align: top; }
  .lbl { color: #64748b; width: 45%; }
  .val { text-align: right; }
  tr { border-bottom: 1px solid #f1f5f9; }
  .grid { display: grid; grid-template-columns: 1fr 1fr; gap: 0 32px; }
  .maziva th { text-align: left; color: #64748b; font-weight: 600; border-bottom: 1px solid #e2e8f0; }
  .maziva td:not(:first-child) { text-align: right; }
  .opis { margin-bottom: 10px; }
  .opis-lbl { color: #64748b; font-weight: 600; margin-bottom: 2px; }
  .opis p { margin: 0; white-space: pre-wrap; }
  .muted { color: #94a3b8; }
  .rev { border: 1px solid #e2e8f0; border-radius: 6px; padding: 8px 10px; margin-bottom: 8px; }
  .rev-head { display: flex; justify-content: space-between; color: #64748b; margin-bottom: 4px; }
  .rev ul { margin: 0; padding-left: 16px; }
  .from { color: #b91c1c; text-decoration: line-through; }
  .to { color: #15803d; font-weight: 600; }
  .cf { color: #64748b; }
${REPORT_HEADER_CSS}
  /* Zero page margins suppress the browser's own print header/footer
     (date, document title, URL); body padding provides the paper margins. */
  @page { margin: 0; }
  @media print { body { margin: 0; padding: 10mm 14mm 12mm; } }
</style>
</head>
<body>
  ${reportHeaderHtml()}
  <div class="titlebar">
    <div>
      <h1>Dnevnik rada stroja</h1>
      <p class="sub">${esc(log.machineName)} (${esc(log.machineInv)})</p>
    </div>
    <div class="datum">Datum: ${esc(formatDateHr(log.date))}</div>
  </div>

  <section><table>${meta}</table></section>
  ${opis}
  <section>
    <h2>Parametri</h2>
    <table>${params}${razlog}</table>
  </section>
  <section><h2>Gorivo</h2><table>${gorivoRows}</table></section>
  <section>
    <h2>Maziva (kg)</h2>
    <table class="maziva">
      <thead><tr><th>Mazivo</th><th>Izmjena</th><th>Dopuna</th></tr></thead>
      <tbody>${maziva}</tbody>
    </table>
  </section>
  ${history}
</body>
</html>`;
}

/**
 * Open a clean, self-contained printout of a work log in a new window and
 * trigger the browser print dialog — from there the user can send it to a
 * printer or choose "Spremi kao PDF". Kept separate from the app's styling so
 * the paper output is predictable regardless of screen CSS. On Android this
 * becomes a PDF named after the machine and date, shared straight away.
 */
export function printWorkLog(log: WorkLog): void {
  const name = `Dnevnik rada - ${log.machineName} - ${formatDateHr(log.date)}`;
  printHtml(buildHtml(log), name, {
    windowFeatures: 'width=900,height=1000',
  });
}
