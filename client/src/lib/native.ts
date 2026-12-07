// Bridges for the few browser features that don't work inside the Android
// WebView (Capacitor). On the web these fall back to the normal browser APIs,
// so callers never need to know which platform they run on.
//
//  - window.open() + window.print(): the WebView has neither popups nor a
//    print dialog → native `Printer` plugin (android/.../PrinterPlugin.java)
//    which opens Android's system print dialog ("Spremi kao PDF" included).
//  - <a download> on a Blob URL: the WebView ignores it → write the file to
//    the app cache and open the Android share sheet.

import { App } from '@capacitor/app';
import { Capacitor, registerPlugin } from '@capacitor/core';
import { Directory, Encoding, Filesystem } from '@capacitor/filesystem';
import { Share } from '@capacitor/share';

export const isNative = Capacitor.isNativePlatform();

/** Label of the print buttons: on the phone it's about getting a PDF, not paper. */
export const PRINT_LABEL = isNative ? 'Spremi PDF' : 'Ispiši / PDF';

/**
 * Android hardware/gesture back: close an open modal first, else go back in
 * the app's history, else leave the app (instead of doing nothing).
 */
export function setupNativeBackButton(): void {
  if (!isNative) return;
  App.addListener('backButton', ({ canGoBack }) => {
    // Every modal is a full-screen `fixed inset-0` overlay that closes on a
    // mousedown on its backdrop — reuse that instead of wiring each modal.
    const overlays = document.querySelectorAll<HTMLElement>('.fixed.inset-0');
    const top = overlays[overlays.length - 1];
    if (top) {
      top.dispatchEvent(new MouseEvent('mousedown', { bubbles: true }));
      return;
    }
    if (canGoBack && window.location.pathname !== '/') window.history.back();
    else App.exitApp();
  });
}

interface PrinterPlugin {
  /** Render the HTML to an A4 PDF and open the share sheet with it. */
  sharePdf(options: {
    html: string;
    /** PDF file name (without .pdf) and share-sheet title. */
    name: string;
    landscape?: boolean;
  }): Promise<void>;
}
const Printer = registerPlugin<PrinterPlugin>('Printer');

interface PrintOptions {
  /** Android: A4 landscape instead of portrait. */
  landscape?: boolean;
  /** Web: size of the print popup window. */
  windowFeatures?: string;
}

/**
 * Print a self-contained HTML document. Web: opens it in a new window and
 * triggers the browser print dialog. Android: makes a PDF straight away and
 * opens the share sheet (save to Files/Drive, mail, WhatsApp…).
 */
export function printHtml(
  html: string,
  name: string,
  { landscape = false, windowFeatures = 'width=1000,height=900' }: PrintOptions = {}
): void {
  if (isNative) {
    Printer.sharePdf({ html, name, landscape }).catch((err) =>
      alert(`Spremanje PDF-a nije uspjelo: ${err?.message ?? err}`)
    );
    return;
  }

  const win = window.open('', '_blank', windowFeatures);
  if (!win) return;
  win.document.open();
  win.document.write(html);
  win.document.close();
  // Wait for layout — printing straight away can beat images (the letterhead
  // logo) to the page and leave them out of the printout.
  win.onload = () => {
    win.focus();
    win.print();
  };
}

/**
 * Save a text file. Web: regular browser download. Android: share sheet, from
 * which the user can save it to Files/Drive or send it by mail/WhatsApp.
 */
export async function saveTextFile(
  filename: string,
  content: string,
  mimeType: string
): Promise<void> {
  if (isNative) {
    try {
      const { uri } = await Filesystem.writeFile({
        path: filename,
        data: content,
        directory: Directory.Cache,
        encoding: Encoding.UTF8,
      });
      await Share.share({ title: filename, files: [uri] });
    } catch (err: any) {
      // Closing the share sheet without picking a target is not an error.
      if (!/cancel/i.test(err?.message ?? '')) {
        alert(`Spremanje datoteke nije uspjelo: ${err?.message ?? err}`);
      }
    }
    return;
  }

  const blob = new Blob([content], { type: mimeType });
  const url = URL.createObjectURL(blob);
  const a = document.createElement('a');
  a.href = url;
  a.download = filename;
  a.click();
  URL.revokeObjectURL(url);
}
