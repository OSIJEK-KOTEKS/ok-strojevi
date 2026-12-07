import type { CapacitorConfig } from '@capacitor/cli';

// Android app shell around the same React client that runs on the web.
// The built `dist/` is bundled into the APK and served from https://localhost
// inside the WebView, so the API must be reached by absolute URL — build with
// `npm run build:android`, which uses `.env.android` (VITE_API_URL = Render URL).
const config: CapacitorConfig = {
  appId: 'hr.okstrojevi.app',
  appName: 'OK Strojevi',
  webDir: 'dist',
  android: {
    // Keep http:// API calls blocked; the Render API is https.
    allowMixedContent: false,
  },
  plugins: {
    SystemBars: {
      // index.html has no `viewport-fit=cover`, so the WebView is laid out
      // between the status bar and the navigation bar — no CSS insets needed.
      insetsHandling: 'native',
      // Dark status-bar icons, to read on the app's light background.
      style: 'LIGHT',
    },
  },
};

export default config;
