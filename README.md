# Connect Your Dots

**[Try the baking-themed web app](https://connect-your-dots-studio.pages.dev/)**

An Android-first, local-first note-writing app for turning short ideas into editable social notes.

## Requirements

- Node.js 22 or newer and pnpm 11
- Android Studio with its Android SDK and an Android device or emulator
- JDK 21+ and Android SDK Platform / Build Tools

## Run the mobile app

```powershell
pnpm install
pnpm --filter @connect/mobile dev
```

To sync changes into the Android project and build a debug APK:

```powershell
pnpm build
pnpm --filter @connect/mobile exec cap sync android
cd apps/mobile/android
.\gradlew.bat assembleDebug
```

The APK is written to `apps/mobile/android/app/build/outputs/apk/debug/app-debug.apk`. The same commands are wrapped in `apps/mobile/scripts/build-debug-apk.ps1`.

The Android project enables `android.overridePathCheck=true` because this project path contains Chinese characters. Gradle also needs JDK 21 or newer for the Android plugin toolchain.

Android test handoff, tester privacy boundaries, and the manual acceptance list are in [docs/beta-release.md](docs/beta-release.md).

## Local data

The Android app uses `@capacitor-community/sqlite` 8.1.1 with Capacitor 8. Its database is opened as `connect-your-dots` in the app's private storage. Migrations run when the database opens. The data store and repositories live in `apps/mobile/src/data/`.

AI works through the built-in relay endpoint without a tester access code. DeepSeek credentials are configured as a Worker Secret by the app owner and are never sent to the app or included in JSON backups. Legacy secure-storage helpers remain for older installs but are not used by the AI client.

JSON backups are versioned, validated and atomically restored. Android export writes to the app cache and opens the system share sheet; import uses the Android file picker. Restore shows record counts and requires explicit confirmation before replacing local data.

Repository tests use Node's SQLite engine against temporary on-disk database files, so they verify actual SQLite queries, transactions, and persistence across connection restarts:

```powershell
pnpm --filter @connect/mobile test
```

## AI relay

The relay lives in `services/ai-relay`. Provider credentials are configured on the relay host and must never be added to the Android app. Set the deployed relay URL as `VITE_AI_RELAY_URL` when building the APK. DeepSeek setup and global quota behavior are documented in `services/ai-relay/README.md`.
