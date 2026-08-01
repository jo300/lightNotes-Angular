# Notes — Setup & Publishing Guide

This is your Notes app rebuilt as a real installable Android app, using
Angular + Capacitor (the "Ionic" native runtime) with Google Sign-In and
Firestore sync. The UI, components, and behavior are the ones from your
uploaded files — nothing about the design was changed.

You need to do a **one-time Firebase setup** before it will run, then you
can build and install it. Everything below is written for someone doing
this for the first time.

---

## 0. Prerequisites (install once)

- **Node.js** 20+ — https://nodejs.org
- **Android Studio** (latest) — https://developer.android.com/studio
  Installing it also installs the Android SDK and a JDK, which is all you
  need to build and install the app on your phone.

---

## 1. Create the Firebase project

1. Go to https://console.firebase.google.com and click **Add project**.
   Name it anything (e.g. "Notes").
2. Once created, open **Build → Authentication → Sign-in method** and
   enable the **Google** provider.
3. Open **Build → Firestore Database → Create database**. Start in
   **production mode** (we'll add proper rules below).

## 2. Register the Web app (for the config keys)

1. In Project settings (gear icon, top left) → **Your apps** → click the
   **`</>`** (web) icon → register an app (any nickname).
2. Firebase shows you a `firebaseConfig` object with `apiKey`,
   `authDomain`, `projectId`, etc. Copy those values into:
   - `src/environments/environment.ts`
   - `src/environments/environment.prod.ts`

   Replace every `YOUR_...` placeholder with the real value.

## 3. Register the Android app (required for native Google Sign-In)

1. Still in Project settings → **Your apps** → click the Android icon →
   **Add app**.
2. **Package name:** `com.jo.notesapp` (must match exactly).
3. **Debug SHA-1 fingerprint:** run this once you have Android Studio /
   the SDK installed, from the project root:
   ```
   cd android
   ./gradlew signingReport
   ```
   Look for the `SHA1` line under the `debug` variant and paste it into
   the Firebase form. (You can add more SHA-1s later, e.g. your release
   key's, the same way — Project settings → Add fingerprint.)
4. Download the generated **`google-services.json`** and place it at:
   ```
   android/app/google-services.json
   ```
   (This file is what lets native Google Sign-In work — without it,
   the sign-in button will fail on your phone.)

## 4. Firestore security rules

Open **Build → Firestore Database → Rules** and replace the contents with
the rules in `firestore.rules` (included in this project) — each user can
only read/write their own notes:

```
rules_version = '2';
service cloud.firestore {
  match /databases/{database}/documents {
    match /users/{userId}/notes/{noteId} {
      allow read, write: if request.auth != null && request.auth.uid == userId;
    }
  }
}
```

Click **Publish**.

---

## 5. Build and install on your phone

From the project root:

```bash
npm install
npm run build            # builds the Angular app into dist/
npx cap sync android      # copies the web build + plugins into the Android project
npx cap open android      # opens it in Android Studio
```

In Android Studio:
1. Let Gradle sync finish (first time takes a few minutes — it downloads
   the Android/Firebase dependencies).
2. Plug your phone in via USB with **USB debugging** enabled (Settings →
   About phone → tap "Build number" 7 times → Developer options → USB
   debugging), or use an emulator.
3. Click the green **Run ▶** button. The app installs and launches on
   your device.

Every time you change the Angular code, re-run:
```bash
npm run build && npx cap sync android
```
then Run again from Android Studio.

---

## 6. Publishing to the Play Store

1. In Android Studio: **Build → Generate Signed Bundle / APK** → choose
   **Android App Bundle (.aab)**.
2. Create a new keystore (first time) and remember the passwords — you'll
   reuse this keystore for every future update. **Back it up somewhere
   safe**; losing it means you can't update the app anymore.
3. Get the **release** SHA-1 the same way as step 3 (`./gradlew
   signingReport`, but for the `release` variant this time) and add it to
   Firebase too, or Google Sign-In will fail on the Play Store build.
4. Go to https://play.google.com/console, create a developer account
   (one-time $25 fee), create a new app, and upload the `.aab` under
   **Production** (or **Internal testing** first, to try it privately).
5. Fill in the store listing (screenshots, description, privacy policy —
   Firebase Auth + Firestore means you're processing user data, so a
   simple privacy policy page is required by Google; a free page on
   GitHub Pages or similar is enough for a personal app).

---

## Project structure quick reference

- `src/app/pages/login/` — your login screen (unchanged)
- `src/app/pages/notes/` — your notes screen (unchanged)
- `src/app/models/note.model.ts` — the `Note` type + color presets
- `src/app/services/auth.service.ts` — Google sign-in, wraps
  `@capacitor-firebase/authentication` so it works natively on Android
  (not just in a browser)
- `src/app/services/notes.service.ts` — Firestore CRUD: realtime sync,
  debounced autosave, offline queueing, sync-status signal
- `src/app/firebase.ts` — Firebase app + Firestore init (with offline
  persistence so the list appears instantly and edits queue while offline)
- `capacitor.config.ts` — native app id/name + Google Sign-In config
- `android/` — the generated native Android project (open this folder,
  or use `npx cap open android`, in Android Studio)

If you ever want an iOS build too: `npx cap add ios` (needs a Mac with
Xcode) — the same Angular/Firebase code works unchanged.
