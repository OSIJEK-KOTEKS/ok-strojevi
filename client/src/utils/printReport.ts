import { WorkLog } from '../api/types';
import { OVJERA_STATUS_LABEL } from '../components/WorkLogDetailModal';
import { formatDateHr, REPORT_HEADER_CSS, reportHeaderHtml } from './reportHeader';

/** One line of the "Kriteriji" block, e.g. ["Razdoblje", "01. 07. 2026. – 31. 07. 2026."]. */
export type ReportCriterion = [string, string];

/** Totals shown under the table. Kept in one place so print and CSV agree. */
export interface ReportTotals {
  count: number;
  ukupno: number;
  stroj: number;
  strojar: number;
  ostvareno: number;
  litara: number;
}

export function sumReport(logs: WorkLog[]): ReportTotals {
  const add = (a: number, b?: number) => a + (b ?? 0);
  return {
    count: logs.length,
    ukupno: logs.reduce((a, l) => add(a, l.params?.ukupno), 0),
    stroj: logs.reduce((a, l) => add(a, l.params?.stroj), 0),
    strojar: logs.reduce((a, l) => add(a, l.params?.strojar), 0),
    ostvareno: logs.reduce((a, l) => add(a, l.params?.ostvarenoSati), 0),
    litara: logs.reduce((a, l) => add(a, l.gorivo?.tankirano ? l.gorivo.litara : 0), 0),
  };
}

/** Trim floating-point noise from summed decimals: 12.300000000000001 → 12.3. */
export function round2(n: number): number {
  return Math.round(n * 100) / 100;
}

const COLUMNS = [
  'Datum',
  'Stroj',
  'Gradilište',
  'Korisnik',
  'Početno',
  'Završno',
  'Ukupno',
  'Stroj (h)',
  'Strojar (h)',
  'Ostvareno',
  'Gorivo (l)',
  'Potvrda',
] as const;

/** The report's cells for one log, in COLUMNS order, as plain strings. */
export function reportCells(l: WorkLog): string[] {
  const n = (v?: number) => (v === undefined || v === null ? '' : String(v));
  return [
    formatDateHr(l.date),
    `${l.machineName} (${l.machineInv})`,
    `${l.siteCode} — ${l.siteName}`,
    l.createdByName,
    n(l.params?.pocetno),
    n(l.params?.zavrsno),
    n(l.params?.ukupno),
    n(l.params?.stroj),
    n(l.params?.strojar),
    n(l.params?.ostvarenoSati),
    l.gorivo?.tankirano ? n(l.gorivo.litara) : '',
    OVJERA_STATUS_LABEL[l.potvrda?.status ?? ''] ?? '',
  ];
}

function esc(value: string): string {
  return value
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;');
}

/**
 * Open the report in a print window with the company letterhead. Landscape:
 * twelve columns do not fit portrait at a legible size.
 */
export function printReport(
  logs: WorkLog[],
  criteria: ReportCriterion[],
  title = 'Izvještaj o radu strojeva'
): void {
  const totals = sumReport(logs);
  const t = (n: number) => String(round2(n));

  const head = COLUMNS.map((c) => `<th>${esc(c)}</th>`).join('');
  const body = logs
    .map(
      (l) =>
        `<tr>${reportCells(l)
          .map((c, i) => `<td class="${i >= 4 ? 'num' : ''}">${esc(c) || '—'}</td>`)
          .join('')}</tr>`
    )
    .join('');

  const foot = `<tr class="totals">
    <td colspan="4">Ukupno (${totals.count} ${totals.count === 1 ? 'dnevnik' : 'dnevnika'})</td>
    <td></td><td></td>
    <td class="num">${t(totals.ukupno)}</td>
    <td class="num">${t(totals.stroj)}</td>
    <td class="num">${t(totals.strojar)}</td>
    <td class="num">${t(totals.ostvareno)}</td>
    <td class="num">${t(totals.litara)}</td>
    <td></td>
  </tr>`;

  const crit = criteria
    .map(([k, v]) => `<div><span class="crit-k">${esc(k)}:</span> ${esc(v)}</div>`)
    .join('');

  const html = `<!doctype html>
<html lang="hr"><head><meta charset="utf-8" /><title>${esc(title)}</title>
<style>
  @page { size: A4 landscape; margin: 12mm; }
  body { font-family: Arial, Helvetica, sans-serif; color: #0f172a; margin: 0; }
  h1 { font-size: 16px; margin: 0 0 10px; }
  ${REPORT_HEADER_CSS}
  .crit { font-size: 11px; line-height: 1.6; margin-bottom: 14px; }
  .crit-k { color: #475569; }
  table { width: 100%; border-collapse: collapse; font-size: 10.5px; }
  th, td { border: 1px solid #cbd5e1; padding: 4px 6px; text-align: left; }
  th { background: #f1f5f9; -webkit-print-color-adjust: exact; print-color-adjust: exact; }
  td.num, th:nth-child(n+5) { text-align: right; }
  tr.totals td { font-weight: 700; background: #f1f5f9; -webkit-print-color-adjust: exact; print-color-adjust: exact; }
  tbody tr { page-break-inside: avoid; }
</style></head>
<body>
  ${reportHeaderHtml(title)}
  <h1>${esc(title)}</h1>
  <div class="crit">${crit}</div>
  <table><thead><tr>${head}</tr></thead><tbody>${body}${foot}</tbody></table>
</body></html>`;

  const win = window.open('', '_blank');
  if (!win) return;
  win.document.write(html);
  win.document.close();
  win.focus();
  win.print();
}

/**
 * Download the same table as CSV. Semicolon-separated with a UTF-8 BOM so
 * Excel on a Croatian locale opens it in columns and renders č/ć/š/ž/đ.
 */
export function downloadReportCsv(
  logs: WorkLog[],
  criteria: ReportCriterion[],
  filename = 'izvjestaj.csv'
): void {
  const totals = sumReport(logs);
  const cell = (v: string) => `"${v.replace(/"/g, '""')}"`;
  const line = (cells: string[]) => cells.map(cell).join(';');

  const rows = [
    ...criteria.map(([k, v]) => line([k, v])),
    '',
    line([...COLUMNS]),
    ...logs.map((l) => line(reportCells(l))),
    line([
      `Ukupno (${totals.count})`,
      '',
      '',
      '',
      '',
      '',
      String(round2(totals.ukupno)),
      String(round2(totals.stroj)),
      String(round2(totals.strojar)),
      String(round2(totals.ostvareno)),
      String(round2(totals.litara)),
      '',
    ]),
  ];

  const blob = new Blob(['﻿' + rows.join('\r\n')], {
    type: 'text/csv;charset=utf-8;',
  });
  const url = URL.createObjectURL(blob);
  const a = document.createElement('a');
  a.href = url;
  a.download = filename;
  a.click();
  URL.revokeObjectURL(url);
}
