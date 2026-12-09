# Fix: APK stuck on the loading screen after the first launch (Redmi)

## Context
On a Redmi phone the APK opens on its first launch after install. After that it stays on the splash screen until the user clears the app's data or reinstalls.

Cause, from the code:
- `app/index.tsx` shows `<SplashScreen />` until `state.sessionRestored` is true.
- `sessionRestored` only becomes true when `restore()` in `src/features/store.tsx` (around line 568) dispatches `RESTORE`.
- `restore()` has **no try/catch**. If any `await` in it rejects, `RESTORE` is never dispatched and the splash stays up for good. There is no timeout.
- On the first launch nothing is stored yet, so `restore()` succeeds. After you sign in, the app writes the stored state, and the next launch reads it back. That is the read that can throw. Clearing data deletes what was stored, which is why that fixes it.

There are two likely ways it throws (both are caught nowhere):
1. **`SecureSessionService.get()`** (`src/storage/SecureSessionService.ts`) calls `SecureStore.getItemAsync` with no catch. Xiaomi/MIUI phones are known for Android Keystore decrypt failures ("Could not decrypt the value…"). Android auto-backup can also restore the encrypted prefs without their key. `isLockEnabled()` already catches this. The session read does not.
2. **`AsyncStorage.getItem("smartclean.mobile.state.v1")`** reads the whole persisted State (tasks, users, notifications, stock and more) as one row. Android's SQLite CursorWindow limit is about 2 MB, so a big organisation's blob throws "Row too big to fit into CursorWindow" when it is read back. `JSON.parse` on a corrupt or cut-off value also throws.

## Changes

### 1. Make restore never strand the app (`mobile/src/src/features/store.tsx`)
- Read each stored value on its own, each with its own catch:
  - state blob: on a read or parse error, `AsyncStorage.removeItem(STORAGE_KEY)` and use `null`.
  - secure session: on error, call `SecureSessionService.clear()` (it can fail too, so catch it) and use `null`. The user sees the login screen, not a frozen splash.
- Wrap the whole body in try/finally so `RESTORE` is **always** dispatched, with `state: null` if anything unexpected fails.
- Add a safety timeout of about 8 s: if `RESTORE` has not been dispatched by then, dispatch it with `null`, so a native call that never returns cannot hang the app. The `cancelled` flag stops a second dispatch.
- Log each failure with the existing logger, so the next report from the device says which read failed.

### 2. Harden `SecureSessionService.get()` (`mobile/src/src/storage/SecureSessionService.ts`)
- Catch errors from `getItemAsync`. On a decrypt failure, delete the three keys and return `null`, the same pattern `isLockEnabled()` uses in `src/services/biometrics.ts`.

### 3. Keep the persisted blob under the row limit (`store.tsx`, persist effect around line 612)
- Persist only what is needed for an offline cold start. Leave out large collections that are fetched again by `refreshBackendData()` on restore anyway (for example `notifications`, `stock`, `assets`, `qrCodes`).
- Before writing, if the serialised size is over about 1.5 MB, write a trimmed version (session identity plus `tasks`, `attendance`, `sites`, `users`) so the read can never cross 2 MB again.
- Confirm which fields the screens need offline before dropping any of them.

### 4. Stop Android backup restoring undecryptable secrets (`mobile/src/app.json`)
- Add `"allowBackup": false` under `android`. Keystore keys are not backed up, so restored SecureStore values cannot be decrypted. Needs a new APK.

### 5. Changelog
- `mobile/CHANGELOG.md`: add `1.38.2 - 2026-12-09` (patch) under Fixed: the app no longer stays on the loading screen after the first launch on some phones. Note that it needs a new APK.
- Web/PWA: no change needed. The web store uses browser storage, which does not have these failure modes. Will check its restore path for the same missing catch and fix it if it is missing.

## Confirming the cause on the device (before or alongside the fix)
With the Redmi on USB: `adb logcat | grep -iE "ReactNativeJS|SecureStore|CursorWindow|Keystore"` while opening the app a second time. "Row too big" means cause 2. "decrypt" or "KeyStore" means cause 1. The fix covers both.

## Verification
- `npm run typecheck`, `npm run lint` and `npm test` in `mobile/src`.
- Unit-test `restore` with AsyncStorage and SecureStore mocked to reject: `sessionRestored` becomes true and the app goes to `/login`.
- Build a preview APK (`npm run build:preview`) and install it on the Redmi. Sign in, force-stop, reopen several times: the app should reach home each time. Also sign in with the biggest organisation account available.
