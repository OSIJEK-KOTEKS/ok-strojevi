import { WorkLog } from '../api/types';
import { OVJERA_STATUS_LABEL } from '../components/WorkLogDetailModal';
import { formatDateHr, REPORT_HEADER_CSS, reportHeaderHtml } from './reportHeader';

/** One line of the "Kriteriji" block, e.g. ["Razdoblje", "01. 07. 2026. – 31. 07. 2026."]. */
export type ReportCriterion = [string, string];

/**
 * One block of the report: its own rows and its own totals. A plain report is a
 * single group with no title; a "po stroju po gradilištu" one has a titled group
 * per machine/site pair.
 */
export interface ReportGroup {
  title: string;
  logs: WorkLog[];
}

/** Totals shown under the table. Kept in one place so print and CSV agree. */
export interface ReportTotals {
  count: number;
  stroj: number;
  strojar: number;
  ostvareno: number;
  litara: number;
}

export function sumReport(logs: WorkLog[]): ReportTotals {
  const add = (a: number, b?: number) => a + (b ?? 0);
  return {
    count: logs.length,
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
  'Stroj (h)',
  'Strojar (h)',
  'Ostvareno sati',
  'Gorivo (l)',
  'Odobrio točenje',
  'Potvrda',
  'Odobrio',
] as const;

/** Index of the last right-aligned (numeric) column, 0-based. */
const LAST_NUM_COL = 9;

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
    n(l.params?.stroj),
    n(l.params?.strojar),
    n(l.params?.ostvarenoSati),
    l.gorivo?.tankirano ? n(l.gorivo.litara) : '',
    odobrioTocenjeText(l),
    OVJERA_STATUS_LABEL[l.potvrda?.status ?? ''] ?? '',
    // Only a confirmed log names anyone; pending and denied ones have no signature.
    l.potvrda?.status === 'approved' ? l.potvrda.potvrdioName : '',
  ];
}

/** Text form of the on-screen OdobrioTocenje cell — same rules, no colour. */
function odobrioTocenjeText(l: WorkLog): string {
  if (!l.gorivo?.tankirano) return '';
  if (l.gorivo.ovjeraStatus === 'approved') return l.gorivo.ovjeraTankiranjaName ?? '';
  if (l.gorivo.ovjeraStatus === 'denied') return 'Ne — Odbijeno';
  return '';
}

/**
 * The bold summary row closing a table. Početno/Završno are counter readings,
 * not quantities, so the label spans them instead of showing a bogus sum.
 */
function totalsRowHtml(totals: ReportTotals, label: string): string {
  const t = (n: number) => String(round2(n));
  return `<tr class="totals">
    <td colspan="6">${esc(label)} (${totals.count} ${
      totals.count === 1 ? 'dnevnik' : 'dnevnika'
    })</td>
    <td class="num">${t(totals.stroj)}</td>
    <td class="num">${t(totals.strojar)}</td>
    <td class="num">${t(totals.ostvareno)}</td>
    <td class="num">${t(totals.litara)}</td>
    <td colspan="3"></td>
  </tr>`;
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
  groups: ReportGroup[],
  criteria: ReportCriterion[],
  title = 'Izvještaj o radu strojeva'
): void {
  const head = COLUMNS.map((c) => `<th>${esc(c)}</th>`).join('');

  const sections = groups
    .map(
      (g) => `${g.title ? `<h2>${esc(g.title)}</h2>` : ''}
      <table><thead><tr>${head}</tr></thead><tbody>
        ${g.logs
          .map(
            (l) =>
              `<tr>${reportCells(l)
                .map(
                  (c, i) =>
                    `<td class="${i >= 4 && i <= LAST_NUM_COL ? 'num' : ''}">${
                      esc(c) || '—'
                    }</td>`
                )
                .join('')}</tr>`
          )
          .join('')}
        ${totalsRowHtml(sumReport(g.logs), 'Ukupno')}
      </tbody></table>`
    )
    .join('');

  // With one section its totals already are the grand total; repeating them
  // would just look like a second, different figure.
  const grand =
    groups.length > 1
      ? `<h2>Sveukupno</h2><table><thead><tr>${head}</tr></thead><tbody>${totalsRowHtml(
          sumReport(groups.flatMap((g) => g.logs)),
          'Sveukupno'
        )}</tbody></table>`
      : '';

  const crit = criteria
    .map(([k, v]) => `<div><span class="crit-k">${esc(k)}:</span> ${esc(v)}</div>`)
    .join('');

  // The letterhead's right edge carries the period, so the reader sees what the
  // sheet covers without reading down into the criteria block.
  const razdoblje = criteria.find(([k]) => k === 'Razdoblje')?.[1] ?? '';

  const html = `<!doctype html>
<html lang="hr"><head><meta charset="utf-8" /><title>${esc(title)}</title>
<style>
  /* Zero page margins suppress the browser's own print header/footer
     (date, document title, URL); body padding provides the paper margins. */
  @page { size: A4 landscape; margin: 0; }
  body { font-family: Arial, Helvetica, sans-serif; color: #0f172a; margin: 0; }
  @media print { body { margin: 0; padding: 10mm 12mm 12mm; } }
  h1 { font-size: 16px; margin: 0 0 10px; }
  /* Each machine/site block starts a fresh table; keep its heading attached to
     it and let long blocks break across pages rather than the heading. */
  h2 { font-size: 12.5px; margin: 16px 0 6px; page-break-after: avoid; }
  table + h2 { margin-top: 18px; }
  ${REPORT_HEADER_CSS}
  .crit { font-size: 11px; line-height: 1.6; margin-bottom: 14px; }
  .crit-k { color: #475569; }
  table { width: 100%; border-collapse: collapse; font-size: 10.5px; }
  th, td { border: 1px solid #cbd5e1; padding: 4px 6px; text-align: left; }
  th { background: #f1f5f9; -webkit-print-color-adjust: exact; print-color-adjust: exact; }
  /* Right-align the numeric block only — the trailing name/status columns
     read better left-aligned. */
  td.num, th:nth-child(n+5):nth-child(-n+10) { text-align: right; }
  tr.totals td { font-weight: 700; background: #f1f5f9; -webkit-print-color-adjust: exact; print-color-adjust: exact; }
  tbody tr { page-break-inside: avoid; }
</style></head>
<body>
  ${reportHeaderHtml(razdoblje)}
  <h1>${esc(title)}</h1>
  <div class="crit">${crit}</div>
  ${sections}
  ${grand}
</body></html>`;

  const win = window.open('', '_blank', 'width=1100,height=900');
  if (!win) return;
  win.document.open();
  win.document.write(html);
  win.document.close();
  // Wait for layout — printing straight away can beat the letterhead logo to
  // the page and leave it out of the printout.
  win.onload = () => {
    win.focus();
    win.print();
  };
}

/**
 * Download the same table as CSV. Semicolon-separated with a UTF-8 BOM so
 * Excel on a Croatian locale opens it in columns and renders č/ć/š/ž/đ.
 */
export function downloadReportCsv(
  groups: ReportGroup[],
  criteria: ReportCriterion[],
  filename = 'izvjestaj.csv'
): void {
  const cell = (v: string) => `"${v.replace(/"/g, '""')}"`;
  const line = (cells: string[]) => cells.map(cell).join(';');

  /** Totals as a data row, padded to the column count. */
  const totalsLine = (totals: ReportTotals, label: string) =>
    line([
      `${label} (${totals.count})`,
      '',
      '',
      '',
      '',
      '',
      String(round2(totals.stroj)),
      String(round2(totals.strojar)),
      String(round2(totals.ostvareno)),
      String(round2(totals.litara)),
      '',
      '',
      '',
    ]);

  const rows = [
    ...criteria.map(([k, v]) => line([k, v])),
    ...groups.flatMap((g) => [
      '',
      ...(g.title ? [line([g.title])] : []),
      line([...COLUMNS]),
      ...g.logs.map((l) => line(reportCells(l))),
      totalsLine(sumReport(g.logs), 'Ukupno'),
    ]),
    ...(groups.length > 1
      ? ['', totalsLine(sumReport(groups.flatMap((g) => g.logs)), 'Sveukupno')]
      : []),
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
