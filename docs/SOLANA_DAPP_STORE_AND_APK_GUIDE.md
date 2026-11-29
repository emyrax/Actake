# Actake APK Build, Signing & Solana dApp Store Publishing Guide

Actake supports **both** official Solana dApp Store APK packaging paths targeting `https://actake.vercel.app` (with **Solana Devnet primary** and **Mainnet-Beta ready**), without requiring any changes to the deployed escrow smart contract (`8uRrtkB96cVD7oWctT7AgHAfUR2sT2xRb8bm5Y5Avdz1`):

1. **Path A — Web App WebView Shell (`solana-mobile webshell`)**: Wraps `https://actake.vercel.app` in an Android WebView shell using `/manifest.json` and `@solana-mobile/wallet-standard-mobile` `v0.7.1` (exceeds the `v0.5.1+` requirement to bypass browser Local Network Access restrictions without TWA/Digital Asset Links).
2. **Path B — Native Android App (`android-app/`)**: Standalone Kotlin + Jetpack Compose app with native CameraX, AlarmManager, GPS/osmdroid, and MWA 2.0 (`com.solanamobile:mobile-wallet-adapter-clientlib-ktx:2.0.7`).

---

## 1. Create a Dedicated Solana dApp Store Signing Key (One-Time)

> **CRITICAL:** If Actake is also published on Google Play, you **must** generate and use a **separate signing key** for the Solana dApp Store. Never reuse a Google Play signing key.
> Never commit `.keystore`, `.jks`, or `keystore.properties` files to Git (all are git-ignored).

```bash
keytool -genkey -v -keystore actake-dapp-store.keystore \
  -alias actake-dapp-store \
  -keyalg RSA \
  -keysize 2048 \
  -validity 10000
```

Store `actake-dapp-store.keystore`, the keystore password, and key password securely — every future dApp Store update must be signed with the exact same key.

---

## 2. Path A — Build & Sign a Web App APK (`solana-mobile webshell`)

### Prerequisites Verified in This Repo
- **Live Manifest:** `https://actake.vercel.app/manifest.json` (also aliased at `/manifest.webmanifest`) serves valid `application/manifest+json` with `name`, `short_name`, `scope`, `start_url`, `display: "standalone"`, and 192×192, 512×512, and maskable PNG icons.
- **MWA WebView Shell Ready:** `@solana-mobile/wallet-standard-mobile` is on `^0.7.1` (`>= 0.5.1`), `appIdentity.icon` uses `/pwa-192x192.png`, both `solana:devnet` (primary) and `solana:mainnet` are registered, and Android WebView shells are recognized natively.
- **Local Toolchain Check (JDK 17+ & Android SDK):**
  ```bash
  npm run apk:doctor
  ```

### Build the Signed Webshell APK (`actake-webshell/` Is Already Bootstrapped)
The Android WebView shell project is already bootstrapped in [`actake-webshell/`](../actake-webshell/) with `https://actake.vercel.app`, package ID `app.actake.webshell`, and Actake's launcher icons imported from `/manifest.json`.

```bash
# Place your dedicated dApp Store keystore at actake-webshell/android.keystore (git-ignored)
export SOLANA_MOBILE_KEYSTORE_PASSWORD="your_keystore_password"
export SOLANA_MOBILE_KEY_PASSWORD="your_key_password"

# Build the signed release APK
npm run apk:webshell:build
# Or directly:
npx solana-mobile@latest webshell build actake-webshell \
  --keystore-path actake-webshell/android.keystore \
  --keystore-alias actake-dapp-store
```

### Verify the Signed Webshell APK
```bash
apksigner verify --print-certs actake-webshell/app/build/outputs/apk/release/app-release.apk
```

---

## 3. Path B — Build & Sign the Native Android APK (`android-app/`)

### Local Build (JDK 17 + Gradle 8.10.2 + Android SDK 35)
1. Place your dedicated dApp Store keystore at `android-app/keystores/actake-dapp-store.keystore` (git-ignored).
2. Copy `android-app/keystore.properties.example` to `android-app/keystore.properties` and fill in:
   - `SOLANA_MOBILE_KEYSTORE_PATH=keystores/actake-dapp-store.keystore`
   - `SOLANA_MOBILE_KEYSTORE_PASSWORD=...`
   - `SOLANA_MOBILE_KEY_ALIAS=actake-dapp-store`
   - `SOLANA_MOBILE_KEY_PASSWORD=...`
   - `ACTAKE_SOLANA_CLUSTER=devnet` (switch to `mainnet-beta` when ready for Mainnet)
   - `ACTAKE_VERSION_CODE` & `ACTAKE_VERSION_NAME` (increment `versionCode` by `+1` for every update)
3. Build the signed release APK using the dedicated `dappStore` signing config:
   ```bash
   cd android-app
   gradle assembleRelease
   ```
   Your signed APK (with `arm64-v8a` ABI and APK v1/v2/v3 signatures) is output to:
   `android-app/app/build/outputs/apk/release/app-release.apk`
4. Verify the signed APK before uploading:
   ```bash
   apksigner verify --print-certs android-app/app/build/outputs/apk/release/app-release.apk
   ```

---

## 4. Automated GitHub Actions Build & Verification

You can build and certificate-verify **Native Android**, **Webshell**, or **Both** directly in GitHub Actions without installing Android Studio locally:

1. Encode your dApp Store keystore to Base64 locally:
   ```bash
   base64 -w 0 actake-dapp-store.keystore
   ```
2. In **GitHub → Settings → Secrets and variables → Actions**, add Secrets:
   - `SOLANA_MOBILE_KEYSTORE_BASE64`
   - `SOLANA_MOBILE_KEYSTORE_PASSWORD`
   - `SOLANA_MOBILE_KEY_ALIAS` (e.g. `actake-dapp-store`)
   - `SOLANA_MOBILE_KEY_PASSWORD`
   And optional Repository Variables:
   - `ACTAKE_API_BASE_URL` (default `https://actake.vercel.app`)
   - `ACTAKE_SOLANA_CLUSTER` (`devnet` default, or `mainnet-beta`)
   - `ACTAKE_ESCROW_PROGRAM_ID` (default `8uRrtkB96cVD7oWctT7AgHAfUR2sT2xRb8bm5Y5Avdz1`)
   - `ACTAKE_ESCROW_WALLET`
3. Open **Actions → Build Actake Solana dApp Store APKs → Run workflow**, choose `both`, `native`, or `webshell`, set the cluster and version numbers, and download the verified release APK artifacts (`apksigner verify --print-certs` runs automatically in CI).

---

## 5. Publish to the Solana dApp Store (`publish.solanamobile.com`)

1. Sign in at [https://publish.solanamobile.com](https://publish.solanamobile.com), connect your publisher wallet, and complete KYC/KYB verification.
2. Create the App Listing and mint your App NFT:
   - Package name: `app.actake.mobile`
   - App name: `Actake`
   - Upload the 512×512 icon (`public/pwa-512x512.png`), 1200×600 feature graphic, and 4+ Android screenshots.
3. Upload your `apksigner`-verified signed release APK in **Releases → New Release** (or via `@solana-mobile/dapp-store-cli`).

### Pre-Submission Checklist
- [ ] Signed with a dedicated Solana dApp Store keystore (separate from Google Play).
- [ ] Passed `apksigner verify --print-certs app-release.apk` with zero warnings/errors.
- [ ] `https://actake.vercel.app/manifest.json` returns HTTP 200 JSON (for Webshell path).
- [ ] `arm64-v8a` ABI included and `versionCode` incremented by `+1` for every release.
- [ ] Tested on Solana Seeker / Android with Seed Vault, Solflare, or Phantom.
