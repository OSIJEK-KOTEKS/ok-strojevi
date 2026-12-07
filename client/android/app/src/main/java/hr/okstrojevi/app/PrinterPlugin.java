package hr.okstrojevi.app;

import android.content.Intent;
import android.net.Uri;
import android.print.PdfWriter;
import android.print.PrintAttributes;
import android.print.PrintDocumentAdapter;
import android.webkit.WebView;
import android.webkit.WebViewClient;

import androidx.core.content.FileProvider;

import com.getcapacitor.Plugin;
import com.getcapacitor.PluginCall;
import com.getcapacitor.PluginMethod;
import com.getcapacitor.annotation.CapacitorPlugin;

import java.io.File;

/**
 * Turns a self-contained HTML document (work log, report) into a PDF and
 * opens the Android share sheet with it — save to Files/Drive, send by mail or
 * WhatsApp. The app's WebView has no window.print(), so the web client calls
 * this instead; see client/src/lib/native.ts.
 */
@CapacitorPlugin(name = "Printer")
public class PrinterPlugin extends Plugin {

    // Kept alive until the PDF is written; a WebView that is garbage-collected
    // mid-layout produces an empty document.
    private WebView pdfWebView;

    @PluginMethod
    public void sharePdf(PluginCall call) {
        String html = call.getString("html");
        if (html == null) {
            call.reject("Nedostaje sadržaj dokumenta.");
            return;
        }
        String name = call.getString("name", "OK Strojevi");
        boolean landscape = Boolean.TRUE.equals(call.getBoolean("landscape", false));

        getActivity().runOnUiThread(() -> {
            WebView webView = new WebView(getActivity());
            webView.getSettings().setJavaScriptEnabled(false);
            webView.setWebViewClient(new WebViewClient() {
                private boolean started = false;

                @Override
                public void onPageFinished(WebView view, String url) {
                    if (started) return; // can fire more than once
                    started = true;
                    writeAndShare(call, view, name, landscape);
                }
            });
            pdfWebView = webView;
            // https://localhost base so relative/app-bundled URLs resolve the same
            // way they do in the app itself.
            webView.loadDataWithBaseURL("https://localhost/", html, "text/html", "UTF-8", null);
        });
    }

    private void writeAndShare(PluginCall call, WebView view, String name, boolean landscape) {
        File dir = new File(getContext().getCacheDir(), "pdf");
        if (!dir.exists() && !dir.mkdirs()) {
            call.reject("Ne mogu pripremiti mapu za PDF.");
            return;
        }
        File file = new File(dir, safeFileName(name) + ".pdf");

        PrintDocumentAdapter adapter = view.createPrintDocumentAdapter(name);
        PrintAttributes attributes = new PrintAttributes.Builder()
            .setMediaSize(landscape
                ? PrintAttributes.MediaSize.ISO_A4.asLandscape()
                : PrintAttributes.MediaSize.ISO_A4.asPortrait())
            .setResolution(new PrintAttributes.Resolution("pdf", "pdf", 600, 600))
            // The documents set their own margins in CSS (@page { margin: 0 }).
            .setMinMargins(PrintAttributes.Margins.NO_MARGINS)
            .build();

        PdfWriter.write(adapter, attributes, file, new PdfWriter.Callback() {
            @Override
            public void onSuccess(File pdf) {
                pdfWebView = null;
                Uri uri = FileProvider.getUriForFile(
                    getContext(), getContext().getPackageName() + ".fileprovider", pdf);
                Intent send = new Intent(Intent.ACTION_SEND)
                    .setType("application/pdf")
                    .putExtra(Intent.EXTRA_STREAM, uri)
                    .putExtra(Intent.EXTRA_SUBJECT, name)
                    .addFlags(Intent.FLAG_GRANT_READ_URI_PERMISSION);
                Intent chooser = Intent.createChooser(send, name);
                chooser.addFlags(Intent.FLAG_GRANT_READ_URI_PERMISSION);
                getActivity().startActivity(chooser);
                call.resolve();
            }

            @Override
            public void onFailure(String message) {
                pdfWebView = null;
                call.reject("Izrada PDF-a nije uspjela: " + message);
            }
        });
    }

    /** File names may not contain path separators or characters Android/Windows reject. */
    private static String safeFileName(String name) {
        String cleaned = name.replaceAll("[\\\\/:*?\"<>|\\r\\n\\t]", "-").trim();
        return cleaned.isEmpty() ? "dokument" : cleaned;
    }
}
