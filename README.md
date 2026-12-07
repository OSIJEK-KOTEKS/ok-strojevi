# OK Strojevi

Monorepo: React (Vite + TS) client and Express 4 + Mongoose 8 (TS) API, with
JWT auth and three roles — **admin**, **control**, **user**.

```
.
├── client/   # Vite + React + TypeScript (deploy to Netlify)
├── server/   # Express 4 + Mongoose 8 + TypeScript (deploy to Render)
├── render.yaml
└── package.json   # root dev scripts
```

## Local development

Prerequisites: Node 18+, and a MongoDB instance (local or MongoDB Atlas).

```bash
npm run install:all

# server env
cp server/.env.example server/.env      # then edit MONGODB_URI / JWT_SECRET
# client env (optional in dev — Vite proxies /api to localhost:5000)
cp client/.env.example client/.env

npm run dev    # runs server (:5000) and client (:5173) together
```

## Auth & roles

- `POST /api/auth/register` — creates a `user`. Elevated roles (`admin`,
  `control`) can only be assigned by an authenticated admin.
- `POST /api/auth/login` — returns `{ token, user }`.
- `GET /api/auth/me` — current user (requires `Authorization: Bearer <token>`).

Route protection on the server: `requireAuth` and `requireRole('admin', …)`
in `server/src/middleware/auth.ts`. On the client: `<ProtectedRoute roles={[…]}>`.

### Creating the first admin

There is no public way to create an admin (by design). Once a user exists,
promote them directly in MongoDB:

```js
db.users.updateOne({ email: "you@example.com" }, { $set: { role: "admin" } })
```

That admin can then register `control`/`admin` users via the API.

## Deployment

- **Client → Netlify**: base directory `client`, build `npm run build`,
  publish `client/dist`. Set `VITE_API_URL` to the Render API URL.
  SPA redirects are in `client/netlify.toml`.
- **Server → Render**: uses `render.yaml`. Set `MONGODB_URI` (Atlas) and
  `CLIENT_ORIGIN` (the Netlify site URL) in the Render dashboard.

## Android app (Capacitor)

The Android app is the same React client wrapped with Capacitor 8 — every
feature built for the web ships to Android with the next build. The native
project lives in `client/android/`.

What is Android-specific:

- `client/src/lib/native.ts` — print (system print dialog, incl. "Spremi kao
  PDF") and CSV export (share sheet) instead of browser popups/downloads, plus
  the hardware back button (closes a modal → goes back → exits).
- `client/android/app/src/main/java/hr/okstrojevi/app/PrinterPlugin.java` —
  the native side of printing.
- `client/.env.android` — `VITE_API_URL` = the Render API URL (the app is
  served from `https://localhost`, which the server always allows via CORS).
- If the Google Maps key has HTTP-referrer restrictions, add
  `https://localhost/*` to them, or the map won't load in the app.

Prerequisites: Android Studio (installs the Android SDK and JDK 21). Gradle
needs JDK 21 — Android Studio's own (`C:\Program Files\Android\Android
Studio\jbr`) works; the Java 17 on `PATH` does not.

```bash
cd client
npm run build:android   # build web bundle with .env.android + copy into android/
npm run android:open    # open in Android Studio → ▶ Run on the phone
npm run android:run     # or build + install on a connected device from the CLI
```

Icons/splash are generated from `client/assets/` with
`npx @capacitor/assets generate --android`.

### Release build for MDM (ManageEngine / Managed Google Play)

One-time: create the signing key and `client/android/keystore.properties`
(copy `keystore.properties.example`). Both are git-ignored. Keep the `.jks`
file and its passwords somewhere safe: every update must be signed with the
same key.

For each release: bump `versionCode` (+1) and `versionName` in
`client/android/app/build.gradle`, then

```bash
cd client
npm run android:release   # → android/app/build/outputs/apk/release/app-release.apk
```

and upload that APK as a new version of the app in ManageEngine.

## Next

Feature work (machines / domain model) is not built yet — pending the
domain spec.
