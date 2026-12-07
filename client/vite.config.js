import { defineConfig, loadEnv } from 'vite';
import react from '@vitejs/plugin-react';
export default defineConfig(function (_a) {
    var mode = _a.mode;
    // The Android app bundles the client and serves it from https://localhost,
    // so relative `/api` calls would go nowhere — it needs the real API URL.
    if (mode === 'android' && !loadEnv(mode, process.cwd()).VITE_API_URL) {
        throw new Error('VITE_API_URL nije postavljen za Android build — upiši URL Render API-ja u client/.env.android.');
    }
    return {
        plugins: [react()],
        server: {
            port: 5173,
            proxy: {
                '/api': 'http://localhost:5000',
            },
        },
    };
});
