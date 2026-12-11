# Christmas Clash: build the Android APK

The game is already inside this project (www/index.html, also copied into android/). You only need Android Studio to turn it into an APK.

## One-time setup
1. Install **Android Studio** (free): https://developer.android.com/studio . Open it once and let it finish downloading its SDK components.
2. Unzip this project somewhere easy, for example your Desktop.

## Build the APK
1. In Android Studio choose **Open** and select the **android** folder inside this project (not the top folder).
2. Wait until the bar at the bottom says Gradle sync is finished. The first time can take several minutes.
3. Top menu: **Build > Build Bundle(s) / APK(s) > Build APK(s)**.
4. When "APK(s) generated successfully" appears, click **locate**. The file is:
   `android/app/build/outputs/apk/debug/app-debug.apk`

## Install on your phone
1. Send app-debug.apk to your phone (USB cable, Google Drive, or Telegram).
2. Tap the file. If Android asks, allow "Install unknown apps" for the app you opened it from.
3. Open **Christmas Clash**. It starts in landscape, fullscreen, and works offline.

## Testing quickly without a phone
In Android Studio use **Device Manager > Create device** to make a virtual phone, then press the green Run button.

## If you change the game later
Replace www/index.html with the new file, then in a terminal in the top project folder run:
`npm install` (first time only) and `npx cap sync android`, then rebuild the APK in Android Studio.

## Turn on accounts and leaderboards in the app (optional)
1. Follow `SETUP-ONLINE.md` (in the website folder) to make your free Supabase project.
2. Open `www/config.js` in this project and paste your Project URL and anon key.
3. In a terminal in this folder run `npx cap sync android`, then build the APK again in Android Studio.
Until you do this, the app works fully offline and the ACCOUNT and RANKS buttons say "not set up yet".

## For the Play Store (later)
The debug APK is for your own devices. A Play Store release needs a signed release build (Build > Generate Signed Bundle / APK) and a Google Play developer account.

## Build the APK without Android Studio (GitHub Actions)

Every push to `main` that changes the game or this folder builds an APK on GitHub.

1. Open the repo on GitHub → **Actions** → **Build Android APK**.
2. Click the newest green run → download **ChristmasClash-debug-apk** under *Artifacts* (a zip with the APK inside).
3. To build without pushing: **Actions → Build Android APK → Run workflow**.

The version number goes up with every build (1.N), so a new APK installs over the old one.

### Optional: signed release / Play Store
Add these repository secrets (Settings → Secrets and variables → Actions):
`KEYSTORE_BASE64` (your .jks file, base64-encoded), `KEYSTORE_PASSWORD`, `KEY_ALIAS`, `KEY_PASSWORD`.
The workflow then also uploads **ChristmasClash-release** (signed .apk + .aab). Never commit the keystore itself.
