package android.print;

import android.os.CancellationSignal;
import android.os.ParcelFileDescriptor;

import java.io.File;
import java.io.IOException;

/**
 * Runs a WebView's PrintDocumentAdapter straight into a PDF file, without the
 * system print dialog.
 *
 * It lives in the `android.print` package because the constructors of
 * LayoutResultCallback / WriteResultCallback are not public in the SDK. This is
 * the standard workaround (also used by react-native-html-to-pdf and others).
 */
public final class PdfWriter {

    public interface Callback {
        void onSuccess(File file);
        void onFailure(String message);
    }

    private PdfWriter() {}

    public static void write(
        final PrintDocumentAdapter adapter,
        final PrintAttributes attributes,
        final File file,
        final Callback callback
    ) {
        adapter.onStart();
        adapter.onLayout(null, attributes, null, new PrintDocumentAdapter.LayoutResultCallback() {
            @Override
            public void onLayoutFinished(PrintDocumentInfo info, boolean changed) {
                final ParcelFileDescriptor fd;
                try {
                    fd = ParcelFileDescriptor.open(
                        file,
                        ParcelFileDescriptor.MODE_CREATE
                            | ParcelFileDescriptor.MODE_TRUNCATE
                            | ParcelFileDescriptor.MODE_READ_WRITE
                    );
                } catch (IOException e) {
                    finish(adapter, null);
                    callback.onFailure(e.getMessage());
                    return;
                }
                adapter.onWrite(
                    new PageRange[] { PageRange.ALL_PAGES },
                    fd,
                    new CancellationSignal(),
                    new PrintDocumentAdapter.WriteResultCallback() {
                        @Override
                        public void onWriteFinished(PageRange[] pages) {
                            finish(adapter, fd);
                            callback.onSuccess(file);
                        }

                        @Override
                        public void onWriteFailed(CharSequence error) {
                            finish(adapter, fd);
                            callback.onFailure(String.valueOf(error));
                        }

                        @Override
                        public void onWriteCancelled() {
                            finish(adapter, fd);
                            callback.onFailure("cancelled");
                        }
                    }
                );
            }

            @Override
            public void onLayoutFailed(CharSequence error) {
                finish(adapter, null);
                callback.onFailure(String.valueOf(error));
            }

            @Override
            public void onLayoutCancelled() {
                finish(adapter, null);
                callback.onFailure("cancelled");
            }
        }, null);
    }

    private static void finish(PrintDocumentAdapter adapter, ParcelFileDescriptor fd) {
        if (fd != null) {
            try {
                fd.close();
            } catch (IOException ignored) {
                // Nothing useful to do; the file is already written or failed.
            }
        }
        adapter.onFinish();
    }
}
