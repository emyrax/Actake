# Actake Native Android APK Build & Solana dApp Store Publishing Guide

This guide covers building a signed `arm64-v8a` release APK from the standalone native Kotlin + Jetpack Compose project in `android-app/` and submitting it to the **Solana dApp Store (`publish.solanamobile.com`)** for Dev3Pack hackathon compliance.

---

## 1. Why `android-app/` Passes Dev3Pack Mobile Rules

- **Ground-up Native Android:** Built with Kotlin, Jetpack Compose Material 3, Android `AlarmManager`, native `MediaPlayer` + haptic wake alarms, **CameraX** live capture, **FusedLocationProvider** GPS, hardware magnetometer compass, and native **osmdroid** maps — **zero WebViews and zero PWA wrappers**.
- **Solana Mobile Stack (MWA 2.0):** Integrates `com.solanamobile:mobile-wallet-adapter-clientlib-ktx:2.0.7` pinned to `Blockchain.Solana.Devnet`, working directly with Solana Seeker Seed Vault, Solflare Mobile, Phantom, and Backpack.
- **Shared Backend & Contract:** Connects over HTTPS to `https://actake.vercel.app/api/*` and your already-deployed Solana Devnet escrow program with no private keys embedded in the APK.

---

## 2. Generate Your Release Signing Keystore (One-Time)

> Never commit `.jks` files or `keystore.properties` to Git (both are already listed in `android-app/.gitignore`).

```bash
keytool -genkeypair -v \
  -keystore android-app/actake-release.jks \
  -alias actake \
  -keyalg RSA \
  -keysize 2048 \
  -validity 10000
```

Save the keystore file and passwords in a secure password manager — Solana dApp Store requires every future app update to be signed with the exact same key.

---

## 3. Build the Signed Release APK

### Option A — Local Build (Android Studio / Gradle 8.10.2 + JDK 17)

1. Copy `android-app/keystore.properties.example` to `android-app/keystore.properties`.
2. Fill in `ANDROID_KEYSTORE_PASSWORD`, `ANDROID_KEY_PASSWORD`, your `ACTAKE_ESCROW_PROGRAM_ID`, and `ACTAKE_ESCROW_WALLET`.
3. Open `android-app/` in Android Studio (or run from terminal with Gradle 8.10.2 + Android SDK 35 installed):

```bash
cd android-app
gradle assembleRelease
```

Your signed release APK (with `arm64-v8a` support enabled) will be generated at:
`android-app/app/build/outputs/apk/release/app-release.apk`

For quick device testing without a release keystore:
```bash
cd android-app
gradle assembleDebug
```

### Option B — Automatic GitHub Actions APK Build (No Local Android Studio Needed)

1. Push your repo to GitHub.
2. Encode your keystore to Base64 locally:
   ```bash
   base64 -w 0 android-app/actake-release.jks
   ```
3. In **GitHub → Settings → Secrets and variables → Actions**, add Secrets:
   - `ANDROID_KEYSTORE_BASE64`
   - `ANDROID_KEYSTORE_PASSWORD`
   - `ANDROID_KEY_ALIAS` (`actake`)
   - `ANDROID_KEY_PASSWORD`
   And Variables (optional):
   - `ACTAKE_API_BASE_URL` (`https://actake.vercel.app`)
   - `ACTAKE_ESCROW_PROGRAM_ID` (your deployed Devnet Program ID)
   - `ACTAKE_ESCROW_WALLET` (your public Devnet escrow address)
4. Open the **Actions** tab → **Build Actake Android APK** → **Run workflow**, then download the signed `actake-android-release-apk` artifact.

---

## 4. Publish to the Solana dApp Store (`publish.solanamobile.com`)

The Solana dApp Store uses the **Publisher Portal** workflow (replacing legacy `dapp-store init` / `config.yaml` commands):

1. **Create Publisher Account & Complete Verification**
   - Sign in at [https://publish.solanamobile.com](https://publish.solanamobile.com) and connect your publisher Solana wallet.
   - Complete Publisher KYC/KYB verification.
2. **Create App Listing & Mint Your App NFT in the Portal**
   - Package name: `app.actake.mobile`
   - App name: `Actake`
   - Short description: `Stake USDC or fee-free SKR on daily habits verified via live AI camera and hunt real-world AR GeoDrops on Solana.`
   - Upload your 512×512 app icon (`public/pwa-512x512.png`), 1200×600 feature banner, and 4+ portrait Android screenshots (Vault, New Stake sheet, CameraX live proof, GeoDrops map & AR claim).
   - Mint the App NFT directly in the portal dashboard.
3. **Upload Signed Release APK (Portal UI or Modern CLI)**
   - **Portal UI:** Upload `app-release.apk` directly under **Releases → New Release** and submit for review.
   - **Or via `@solana-mobile/dapp-store-cli` (CI/CD):**
     1. Generate an API key at `https://publish.solanamobile.com/dashboard/settings/api-keys`.
     2. Run:
        ```bash
        npm install -g @solana-mobile/dapp-store-cli
        export DAPP_STORE_API_KEY="your-portal-api-key"

        dapp-store \
          --apk-file ./android-app/app/build/outputs/apk/release/app-release.apk \
          --keypair ~/.config/solana/id.json \
          --whats-new "Initial Actake Solana Mobile release with MWA 2.0, CameraX live proof, loud wake alarms, and GeoDrops AR."
        ```

### Pre-Submission Checklist for Solana dApp Store Review

- [ ] Built with `assembleRelease` and signed with your production release keystore (debug APKs are rejected).
- [ ] `arm64-v8a` ABI included (configured in `android-app/app/build.gradle.kts`).
- [ ] `versionCode` incremented by `+1` and `versionName` updated for every subsequent submission.
- [ ] Tested on Android / Solana Seeker with Solflare or Seed Vault installed on Solana Devnet.
- [ ] Privacy policy URL & support contact filled in on `publish.solanamobile.com`.
