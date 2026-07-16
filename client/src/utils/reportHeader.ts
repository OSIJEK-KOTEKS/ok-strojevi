import { LOGO_DATA_URI } from '../assets/logoInline';

/**
 * Shared company letterhead for printable reports and PDF downloads.
 *
 * The logo comes from a committed base64 module so it is always rendered in
 * the standalone print window and in PDFs saved from it — a regular asset URL
 * would not reliably resolve from an `about:blank` document and could race
 * the print dialog while loading (Vite's `?inline` import only inlines in
 * production builds, not in dev).
 */

const COMPANY = {
  name: 'Osijek-Koteks d.d.',
  address: 'Šamačka 11, 31000 Osijek, Hrvatska',
  phones: 'Tel: +385 31 227 700 | Fax: +385 31 227 777',
  online: 'Email: info@osijek-koteks.hr | Web: www.osijek-koteks.hr',
};

function escText(value: string): string {
  return value
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;');
}

/** Format an ISO date (YYYY-MM-DD) as "16. 07. 2026."; other input is passed through. */
export function formatDateHr(iso: string): string {
  const m = /^(\d{4})-(\d{2})-(\d{2})/.exec(iso);
  return m ? `${m[3]}. ${m[2]}. ${m[1]}.` : iso;
}

/** CSS for the letterhead — include once in the report document's <style>. */
export const REPORT_HEADER_CSS = `
  .doc-head {
    display: flex;
    justify-content: space-between;
    align-items: center;
    gap: 24px;
    border-top: 1.5px solid #0f172a;
    border-bottom: 1.5px solid #0f172a;
    padding: 10px 2px;
    margin-bottom: 24px;
    -webkit-print-color-adjust: exact;
    print-color-adjust: exact;
  }
  .doc-head-left { display: flex; align-items: center; gap: 14px; }
  .doc-logo { height: 60px; width: auto; }
  .doc-firm { font-size: 11.5px; line-height: 1.45; }
  .doc-firm-name { font-weight: 700; font-size: 12.5px; }
  .doc-head-right { font-size: 12px; white-space: nowrap; }
`;

/**
 * Build the letterhead markup. `rightText` is an optional plain-text label
 * shown on the right edge; it is HTML-escaped here.
 */
export function reportHeaderHtml(rightText?: string): string {
  return `<header class="doc-head">
    <div class="doc-head-left">
      <img class="doc-logo" src="${LOGO_DATA_URI}" alt="${escText(COMPANY.name)}" />
      <div class="doc-firm">
        <div class="doc-firm-name">${escText(COMPANY.name)}</div>
        <div>${escText(COMPANY.address)}</div>
        <div>${escText(COMPANY.phones)}</div>
        <div>${escText(COMPANY.online)}</div>
      </div>
    </div>
    ${rightText ? `<div class="doc-head-right">${escText(rightText)}</div>` : ''}
  </header>`;
}
