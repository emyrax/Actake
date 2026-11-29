<div align="center">

<br />

<!-- Actake Brand Header -->
<h1>
  <img src="https://img.shields.io/badge/✓%20ACTAKE-Social%20Accountability%20%26%20AR%20GeoDrops-F16A2E?style=for-the-badge&labelColor=111114" alt="Actake Protocol" height="44" />
</h1>
 <h1> core integrations easy link to integration: </h1>
 
 <h3><a href="https://github.com/emyrax/Actake/blob/main/src/solana/pollarBridge.ts">pollar Bridge</a> | <a href="https://github.com/emyrax/Actake/blob/main/src/context/ActakePollarProvider.tsx">Actake Pollar Provider</a> | <a href="https://github.com/emyrax/Actake/tree/main/supabase">supabese</a> | <a href="https://github.com/emyrax/Actake/tree/main/src/solana">solana</a> | <a href="https://github.com/emyrax/Actake/tree/main/programs/actake_escrow/programs/actake_escrow/src"> > deployed smart contract<</a> </h3>
  

  
  <strong>Put Real Skin in the Game. Beat the Alarm. Hunt Real-World 3D AR GeoDrops.</strong>
</h3>

<p>
  <em>A cross-platform Solana social accountability, AI-verified habit staking &amp; location-based 3D AR GeoDrops protocol powered by Anchor Escrow, Gemini Vision &amp; Voice AI, Three.js, Solana Mobile MWA, and Pollar.</em>
</p>

<p>
  <a href="https://actake.vercel.app">
    <img src="https://img.shields.io/badge/Live%20Web%20App-actake.vercel.app-F16A2E?style=for-the-badge&logo=vercel&logoColor=white" alt="Live App" />
  </a>
  <a href="https://solscan.io/account/8uRrtkB96cVD7oWctT7AgHAfUR2sT2xRb8bm5Y5Avdz1?cluster=devnet">
    <img src="https://img.shields.io/badge/Solscan-Escrow%20Program-14F195?style=for-the-badge&logo=solana&logoColor=0B0C10" alt="View Program on Solscan" />
  </a>
  <a href="https://explorer.solana.com/address/8uRrtkB96cVD7oWctT7AgHAfUR2sT2xRb8bm5Y5Avdz1?cluster=devnet">
    <img src="https://img.shields.io/badge/Solana%20Explorer-Devnet-9945FF?style=for-the-badge&logo=solana&logoColor=white" alt="Solana Explorer" />
  </a>
  <img src="https://img.shields.io/badge/Anchor-0.30.1-38BDF8?style=for-the-badge&logo=rust&logoColor=white" alt="Anchor 0.30.1" />
  <img src="https://img.shields.io/badge/Solana%20Mobile-Native%20%2B%20Webshell%20APK-111114?style=for-the-badge&logo=android&logoColor=3DDC84" alt="Solana Mobile APK" />
</p>

<p>
  <a href="#-dev3pack-hackathon-submission-checklist"><strong>Hackathon Checklist</strong></a> ·
  <a href="#-solana-mobile--android-apks-native--webshell"><strong>Solana Mobile APKs</strong></a> ·
  <a href="#-solana-dapp-store-signing--publishing"><strong>dApp Store Publishing</strong></a> ·
  <a href="#-solana-smart-contract--solscan-verification"><strong>Smart Contract</strong></a> ·
  <a href="#-geodrops-ar-scavenger-hunts--brand-ar-3d-studio"><strong>GeoDrops AR</strong></a> ·
  <a href="#-quick-start--deployment"><strong>Quick Start</strong></a>
</p>

</div>

---

## 🏆 Dev3Pack Hackathon Submission Checklist

| Requirement | Status | Reference in This Repository |
| :--- | :---: | :--- |
| **Project Name & Description** | ✅ Ready | **Actake** — Solana Mobile social accountability, AI-verified habit staking & real-world AR GeoDrops. |
| **Native Android APK (Kotlin)** | ✅ Ready | Standalone native Kotlin + Jetpack Compose project in [`android-app/`](./android-app/) with dedicated `dappStore` signing config (`v1`/`v2`/`v3`, `arm64-v8a`). |
| **Webshell Android APK** | ✅ Bootstrapped | Official `solana-mobile webshell` Android project bootstrapped in [`actake-webshell/`](./actake-webshell/) wrapping `https://actake.vercel.app` via [`public/manifest.json`](./public/manifest.json). |
| **Solana Mobile Stack & MWA** | ✅ Ready | Native `com.solanamobile:mobile-wallet-adapter-clientlib-ktx:2.0.7` in [`android-app/`](./android-app/) + `@solana-mobile/wallet-standard-mobile` `^0.7.1` (`>= 0.5.1` LNA-safe WebView shell bridge) in [`src/solana/`](./src/solana/). |
| **Automated CI & Verification** | ✅ Ready | Dual-target GitHub Actions pipeline [`.github/workflows/build-android-apk.yml`](./.github/workflows/build-android-apk.yml) with automated `apksigner verify --print-certs`. |
| **Meaningful Solana Interaction** | ✅ Ready | On-chain Devnet habit stake escrow transactions, Ed25519-attested live check-ins, and geofenced GeoDrop reward claims verifiable on Solscan. |
| **Solana dApp Store Submission** | ✅ Guide Included | Dedicated signing key rules, APK verification & Publisher Portal (`publish.solanamobile.com`) guide in [`docs/SOLANA_DAPP_STORE_AND_APK_GUIDE.md`](./docs/SOLANA_DAPP_STORE_AND_APK_GUIDE.md). |
| **Contract Deployment Address** | ✅ Deployed (Untouched) | `8uRrtkB96cVD7oWctT7AgHAfUR2sT2xRb8bm5Y5Avdz1` — see [Solana Smart Contract & Solscan Verification](#-solana-smart-contract--solscan-verification). |
| **Public GitHub Repo + Setup** | ✅ Ready | Full Web, Native Android, and Webshell APK setup in [Quick Start](#-quick-start--deployment). |
| **Demo Video (<3m) & Live Link** | ✅ Ready | Live Web Demo: [`https://actake.vercel.app`](https://actake.vercel.app) · 2:45 Demo Script: [`docs/DEMO_VIDEO_SCRIPT.md`](./docs/DEMO_VIDEO_SCRIPT.md). |

---

## 📱 Solana Mobile & Android APKs (Native + Webshell)

Actake supports **both** official Solana dApp Store Android packaging paths targeting `https://actake.vercel.app` (with **Solana Devnet primary** and **Mainnet-Beta ready**), connecting directly to the deployed Anchor escrow contract (`8uRrtkB96cVD7oWctT7AgHAfUR2sT2xRb8bm5Y5Avdz1`) with zero smart contract changes.

### Path A — Native Android APK (`android-app/`, Kotlin + Jetpack Compose)

A standalone, ground-up native Android application in [`android-app/`](./android-app/) with zero WebViews:

- **Native MWA 2.0 (`SolanaMwaManager.kt`):** One-tap wallet sign-in and transaction signing with Solana Seeker Seed Vault, Solflare Mobile, Phantom, and Backpack (`Devnet` primary via `ACTAKE_SOLANA_CLUSTER`, `Mainnet-Beta` ready), backed by `EncryptedSharedPreferences`.
- **Habit Staking & Non-Mutable Wake Alarms (`VaultScreen.kt`, `HabitAlarmScheduler.kt`):** Live Devnet SOL/USDC/SKR balances, MWA stake locking, and native Android `AlarmManager` wake alarms with looping audio and tactile haptics.
- **Anti-Cheat Live CameraX Proof (`CameraProofScreen.kt`):** Randomized live physical verification captured directly via CameraX (no gallery upload), attested by Actake's Gemini Vision & Ed25519 Oracle.
- **GeoDrops Map, GPS/Compass & AR Claim (`HuntsScreen.kt`, `LocationCompassManager.kt`):** Native `osmdroid` geofences, strictly opt-in `FusedLocationProvider` GPS + magnetometer compass radar (plus Indoor Demo Mode), and a CameraX AR claim overlay.
- **Dedicated `dappStore` Release Signing:** `android-app/app/build.gradle.kts` configures a dedicated `dappStore` signing config (`enableV1Signing`, `enableV2Signing`, `enableV3Signing`, `arm64-v8a`), supports `SOLANA_MOBILE_KEYSTORE_*` and `ANDROID_KEYSTORE_*` env vars, and reads configurable `ACTAKE_VERSION_CODE` / `ACTAKE_VERSION_NAME`.

```bash
# Build Debug APK locally (requires Android SDK 35 + JDK 17 + Gradle 8.10.2)
cd android-app
gradle assembleDebug

# Build Signed arm64-v8a Release APK for Solana dApp Store
cp keystore.properties.example keystore.properties
# Fill in your dedicated dApp Store keystore credentials (never commit keystores!)
gradle assembleRelease

# Verify APK signature certificate
apksigner verify --print-certs app/build/outputs/apk/release/app-release.apk
```

### Path B — Solana Mobile Webshell APK (`actake-webshell/`, `solana-mobile webshell`)

Actake also ships a **bootstrapped Android WebView shell project** in [`actake-webshell/`](./actake-webshell/) generated with the official `solana-mobile webshell` CLI wrapping `https://actake.vercel.app`:

- **Why WebView Shell Instead of TWA/Bubblewrap:** Chrome's Local Network Access (LNA) restrictions break Mobile Wallet Adapter connections inside TWA/Bubblewrap wrappers. The Solana Mobile WebView shell handles wallet intents natively without needing Digital Asset Links.
- **LNA-Safe MWA Integration (`v0.7.1`):** Uses `@solana-mobile/wallet-standard-mobile` `^0.7.1` (exceeding the required `v0.5.1+`), root-relative icon URI `/pwa-192x192.png`, default authorization caching, multi-cluster registration (`solana:devnet` primary + `solana:mainnet` ready), and native Android WebView shell detection in [`src/solana/registerMwa.ts`](./src/solana/registerMwa.ts) and [`src/solana/walletManager.ts`](./src/solana/walletManager.ts).
- **Spec-Compliant Web Manifest:** [`public/manifest.json`](./public/manifest.json) (also aliased at `/manifest.webmanifest`) is served cleanly as `application/manifest+json` across Express, Vite, and Vercel rewrites (`vercel.json`) with 192×192, 512×512, and maskable PNG launcher icons already baked into [`actake-webshell/`](./actake-webshell/).

```bash
# Check local JDK 17+ & Android SDK prerequisites
npm run apk:doctor

# (Optional) Re-initialize webshell from live manifest
npx solana-mobile@latest webshell init actake-webshell --url https://actake.vercel.app

# Build signed Webshell release APK (place dedicated keystore at actake-webshell/android.keystore)
export SOLANA_MOBILE_KEYSTORE_PASSWORD="your_keystore_password"
export SOLANA_MOBILE_KEY_PASSWORD="your_key_password"
npm run apk:webshell:build

# Verify APK signature certificate
apksigner verify --print-certs actake-webshell/app/build/outputs/apk/release/app-release.apk
```

---

## 🏪 Solana dApp Store Signing & Publishing

> **Important Signing Rule:** If Actake is also published on Google Play, you **must** generate and use a **separate signing key** for the Solana dApp Store. Never commit `.keystore`, `.jks`, or `keystore.properties` files to Git (all are git-ignored).

1. **Generate a Dedicated Solana dApp Store Keystore (One-Time):**
   ```bash
   keytool -genkey -v -keystore actake-dapp-store.keystore \
     -alias actake-dapp-store \
     -keyalg RSA \
     -keysize 2048 \
     -validity 10000
   ```
2. **Build & Auto-Verify via GitHub Actions (No Local Android Studio Required):**
   - Base64-encode your keystore (`base64 -w 0 actake-dapp-store.keystore`) and add repository Secrets: `SOLANA_MOBILE_KEYSTORE_BASE64`, `SOLANA_MOBILE_KEYSTORE_PASSWORD`, `SOLANA_MOBILE_KEY_ALIAS`, and `SOLANA_MOBILE_KEY_PASSWORD`.
   - Open **Actions → Build Actake Solana dApp Store APKs → Run workflow**, select `both`, `native`, or `webshell` plus cluster (`devnet` or `mainnet-beta`) and version numbers.
   - CI builds the signed release APK(s), automatically runs `apksigner verify --print-certs`, and uploads the verified release artifacts.
3. **Submit to Solana dApp Store (`publish.solanamobile.com`):**
   - Sign in at [https://publish.solanamobile.com](https://publish.solanamobile.com) with your publisher wallet, complete KYC/KYB verification, mint your App NFT, and upload the verified `app-release.apk` under **Releases → New Release** (or submit via `@solana-mobile/dapp-store-cli` using your Portal API key and publisher keypair).
   - Full step-by-step instructions live in [`docs/SOLANA_DAPP_STORE_AND_APK_GUIDE.md`](./docs/SOLANA_DAPP_STORE_AND_APK_GUIDE.md).

---

## 🎯 Pitch Deck — Why Actake?

### 1. The Problem: Traditional Habit Trackers & Passive Ads Are Built to Be Ignored

Every year, millions of people download habit trackers and alarm apps — and abandon them within 14 days. At the same time, brands spend billions on static digital banner ads that users scroll right past.

| Broken Mechanic | Why People Quit or Ignore It |
| :--- | :--- |
| **Zero Consequences** | Tapping *"Snooze"* or skipping a gym session costs $0. |
| **Honor-System Checkmarks** | Anyone can tap *"Done"* from bed while lying to themselves. |
| **Fake Photo Uploads** | Basic accountability apps let users upload old photos from their camera roll. |
| **Forgettable Banner Ads** | Traditional brand promotions generate zero real-world foot traffic or interactive engagement. |
| **High Crypto Friction** | Web3 dApps require browser extensions, manual RPC configuration, and confusing seed phrases before a user even takes their first action. |

---

### 2. The Solution: Programmable Accountability + Real-World 3D AR GeoDrops

**Actake turns everyday consistency and real-world exploration into an on-chain experience where showing up pays — and brands turn physical landmarks into interactive 3D AR treasure hunts.**

1. **💰 Stake Real Value Behind Your Habit** — Lock **SPL USDC** or **0%-fee Token-2022 SKR** into a non-custodial Solana escrow vault behind a daily alarm cutoff (e.g., *06:00 AM Morning Wakeup*, *07:00 AM Gym*, *09:00 PM Deep Study*).
2. **🔊 Non-Dismissible Loud Alarms** — When your deadline hits, Actake triggers a persistent Web Audio alarm (`Siren`, `Klaxon`, `Chime`, or `Pulse`) that refuses to quit until you prove you are awake and active.
3. **📸 Anti-Cheat Randomized Live Camera Challenge** — No static checklists. No gallery uploads. Our Gemini Vision Oracle generates a **brand-new randomized physical target** (avoiding your last 7–10 verified items) and requires a live camera capture verified in real time.
4. **🌍 Full-Screen GeoDrops AR Scavenger Hunts (`/hunts`)** — Map real-world circle or custom polygon geofences, track **live competing hunters** as uniquely colored dots with hover/tap distance and hunt tooltips, walk into the zone with live GPS + magnetometer compass radar (or test from anywhere with **Indoor Demo Mode**), and tap floating 3D AR drops to unlock on-chain USDC/SKR rewards.
5. **🎨 Brand AR 3D Studio** — Brands and creators can drop classic 3D treasure chests, upload any 2D brand image rendered with **real sculpted 3D depth**, let **Gemini AI convert a 2D image into an interactive 3D sculpture**, or upload their own custom `.glb` 3D model.
6. **🔐 Stateless On-Chain Ed25519 Verification** — Both live camera proofs and GPS geofence unlocks are signed by Actake's Ed25519 Oracle and verified natively on Solana Devnet via `Ed25519Program`.

---

## 🌍 GeoDrops AR Scavenger Hunts & Brand AR 3D Studio

GeoDrops (`/hunts`) brings real-world augmented reality scavenger hunts to Solana Mobile and modern web browsers — without requiring any smart contract redeployment or unsolicited sensor prompts.

### Full-Screen Map-First Navigation & Live Competing Hunters
- **Edge-to-Edge Full-Screen Map**: Entering any hunt immediately launches a clean, full-screen interactive Leaflet map displaying the highlighted geofence radius or custom multi-corner polygon area.
- **Instant Guide Pop-Up & Collapsed-by-Default HUD**: A crisp welcome pop-up explains the 2-step unlock flow and lets hunters choose **Enable AR & Sensor Mode** (live GPS + compass + rear camera), **Indoor Demo** (virtual walk & compass sliders for desktop/indoor testing), or **Explore Map**. Every write-up, lore card, map hint, and demo slider stays neatly collapsed until tapped.
- **Real-Time Competing Hunters (`/ws/hunts-presence`)**: Opt-in live hunters appear as uniquely colored dots on the Leaflet map with hover/tap tooltips showing their live distance to the target, active hunt name, and lead/lag race comparison. Toggle seamlessly between **This Hunt** and **All Hunts**, with server-side ~20m safety fuzzing protecting exact street-level coordinates.
- **Strict Opt-In Hardware Gate**: Camera, high-accuracy GPS (`useHighAccuracyGPS`), compass (`useCompassHeading`), WebXR/Camera AR (`useARSession`), and live location sharing stay completely dormant until the user explicitly opts in.

### Brand AR 3D Studio (4 Ways to Drop 3D Assets in AR)

| Asset Mode | How It Works | Ideal Use Case |
| :--- | :--- | :--- |
| **3D Treasure Chest** | Procedural 10-part PBR hinged chest with metallic lock, floating animation, and 36-coin burst on unlock. | Community hunts, campus drops, everyday token giveaways. |
| **3D Depth Brand Image** | Upload any PNG, JPG, or WebP logo or poster — Actake computes a real luminance/alpha height displacement + bump map inside a sculpted 3D `card`, `medallion`, or `cutout` casing with adjustable depth strength and accent glow. | Fast brand launches where you only have a 2D logo, mascot, or product visual. |
| **AI Image → 3D Sculpture** | Upload a 2D brand image and click **Convert Image to 3D with AI** — server-side **Gemini 4 Hydrogen** analyzes the visual and builds a multi-part PBR 3D monument with your brand emblem mounted in 3D on the hero face. | Eye-catching 3D sponsored monuments without hiring a 3D artist. |
| **Custom `.GLB` Upload** *(Optional)* | Upload your own binary glTF 2.0 (`.glb`, up to 10 MB, magic-byte validated on the server) — auto-centered, auto-scaled, and rendered with embedded animations via `GLTFLoader`. | Bespoke 3D mascots, sneakers, beverages, collectibles, and flagship brand models. |

---

## 📣 For Brands & Communities — Launch AR Hunts & Activations on Actake

**We invite brands, Web3 communities, event organizers, cafes, retail flagships, and campus clubs to host location-based AR listing hunts and interactive 3D advertisements on Actake.**

Instead of paying for passive impressions that disappear in a feed, turn real-world locations into verifiable foot-traffic experiences powered by Actake's distinct 3D AR engine and transparent Solana escrow:

- **Turn Your Logo or Product Into a Floating 3D AR Drop in 60 Seconds**: Upload a 2D image for instant 3D depth embossing, convert it into a bespoke AI 3D sculpture, or drop your own `.glb` brand model directly inside **Create Hunt → Brand AR 3D Studio**.
- **Draw Exact Real-World Geofences**: Pin a storefront, conference booth, pop-up venue, or festival lawn with a `15m`, `25m`, or `50m` radius — or trace a custom multi-corner polygon boundary right on the map.
- **Verifiable On-Chain Proof of Presence**: Every reward claim requires real GPS proximity (`<= 25m` accuracy in live mode) verified by Actake's server-side Haversine + polygon gate and signed with an Ed25519 attestation on Solana Devnet.
- **Live Competitive Race Visibility**: Opted-in hunters see competing players converging on your drop as unique colored dots with live distance tooltips, boosting urgency and foot-traffic engagement.
- **Zero Friction for Attendees**: Explorers join public hunts for free and sign unlocks with **Pollar** (Email, Google, Passkey), **Solana Seeker Seed Vault (MWA)**, Phantom, Solflare, or an instant Devnet vault.

> **Ready to drop a sponsored GeoDrop or community campaign?** Open the live web app, head to **Hunts (`/hunts`)**, click **Create Hunt**, map your real-world location, customize your 3D brand drop in **Brand AR 3D Studio**, and fund your USDC or 0%-fee SKR prize pool directly on Solana Devnet.

---

### Protocol Economics & Token Matrix

| Asset | Token Standard | Protocol Fee (on Slashed Bonus) | ACT Points Multiplier | Missed Solo Stake Routing | Missed Squad Stake Routing |
| :--- | :--- | :---: | :---: | :--- | :--- |
| **USDC** | SPL Token (6 decimals) | **1.5%** | `1.0×` | 50% back to owner / 50% to Actake Fee Treasury | Split among verified Squad winners |
| **SKR** *(Seeker)* | Token-2022 (6 decimals) | **0.0% (Fee-Free)** | `1.2×` | 50% back to owner / 50% to Actake Fee Treasury | Split among verified Squad winners |

---

## 🔗 Solana Smart Contract & Solscan Verification

Actake's on-chain escrow logic lives in [`programs/actake_escrow/programs/actake_escrow/src/lib.rs`](./programs/actake_escrow/programs/actake_escrow/src/lib.rs) (Anchor `0.30.1`, Rust). All GeoDrops AR & Brand 3D Studio features work cleanly alongside the already-deployed contract with **zero smart contract modifications or redeployment required**.

### Deployed Program & On-Chain Addresses (Solana Devnet)

| Component | On-Chain Address / Program ID | Inspect on Solscan | Inspect on Solana Explorer |
| :--- | :--- | :---: | :---: |
| **Actake Escrow Contract (`actake_escrow`)** | `8uRrtkB96cVD7oWctT7AgHAfUR2sT2xRb8bm5Y5Avdz1` | [![View on Solscan](https://img.shields.io/badge/Solscan-Inspect%20Program-14F195?style=flat-square&logo=solana&logoColor=0B0C10)](https://solscan.io/account/8uRrtkB96cVD7oWctT7AgHAfUR2sT2xRb8bm5Y5Avdz1?cluster=devnet) | [![Solana Explorer](https://img.shields.io/badge/Explorer-Devnet-9945FF?style=flat-square&logo=solana&logoColor=white)](https://explorer.solana.com/address/8uRrtkB96cVD7oWctT7AgHAfUR2sT2xRb8bm5Y5Avdz1?cluster=devnet) |
| **Native Ed25519 Signature Verify Program** | `Ed25519SigVerify111111111111111111111111111` | [![View on Solscan](https://img.shields.io/badge/Solscan-Ed25519%20Program-14F195?style=flat-square&logo=solana&logoColor=0B0C10)](https://solscan.io/account/Ed25519SigVerify111111111111111111111111111?cluster=devnet) | [![Solana Explorer](https://img.shields.io/badge/Explorer-Devnet-9945FF?style=flat-square&logo=solana&logoColor=white)](https://explorer.solana.com/address/Ed25519SigVerify111111111111111111111111111?cluster=devnet) |
| **Solana Memo Program v2** *(Receipts)* | `MemoSq4gqABAXKb96qnH8TysNcWxMyWCqXgDLGmfcHr` | [![View on Solscan](https://img.shields.io/badge/Solscan-Memo%20v2-14F195?style=flat-square&logo=solana&logoColor=0B0C10)](https://solscan.io/account/MemoSq4gqABAXKb96qnH8TysNcWxMyWCqXgDLGmfcHr?cluster=devnet) | [![Solana Explorer](https://img.shields.io/badge/Explorer-Devnet-9945FF?style=flat-square&logo=solana&logoColor=white)](https://explorer.solana.com/address/MemoSq4gqABAXKb96qnH8TysNcWxMyWCqXgDLGmfcHr?cluster=devnet) |
| **Devnet USDC Mint** *(SPL Token)* | `4zMMC9srt5Ri5X14GAgXhaHii3GnPAEERYPJgZJDncDU` | [![View on Solscan](https://img.shields.io/badge/Solscan-USDC%20Mint-2775CA?style=flat-square&logo=solana&logoColor=white)](https://solscan.io/token/4zMMC9srt5Ri5X14GAgXhaHii3GnPAEERYPJgZJDncDU?cluster=devnet) | [![Solana Explorer](https://img.shields.io/badge/Explorer-Devnet-9945FF?style=flat-square&logo=solana&logoColor=white)](https://explorer.solana.com/address/4zMMC9srt5Ri5X14GAgXhaHii3GnPAEERYPJgZJDncDU?cluster=devnet) |
| **Seeker SKR Mint** *(Token-2022)* | `SKR1111111111111111111111111111111111111111` | [![View on Solscan](https://img.shields.io/badge/Solscan-SKR%20Mint-F16A2E?style=flat-square&logo=solana&logoColor=white)](https://solscan.io/token/SKR1111111111111111111111111111111111111111?cluster=devnet) | [![Solana Explorer](https://img.shields.io/badge/Explorer-Devnet-9945FF?style=flat-square&logo=solana&logoColor=white)](https://explorer.solana.com/address/SKR1111111111111111111111111111111111111111?cluster=devnet) |

> **💡 Deployed Program & Mainnet Readiness:** Both the web app (`VITE_ACTAKE_ESCROW_PROGRAM_ID`, `VITE_SOLANA_CLUSTER`) and the native Android app (`ACTAKE_ESCROW_PROGRAM_ID`, `ACTAKE_SOLANA_CLUSTER` in `android-app/keystore.properties` or GitHub Actions variables) default to the live Devnet program `8uRrtkB96cVD7oWctT7AgHAfUR2sT2xRb8bm5Y5Avdz1` and can promote to Mainnet-Beta cleanly without modifying smart contract source code. See [`programs/actake_escrow/DEPLOY_DEVNET.md`](./programs/actake_escrow/DEPLOY_DEVNET.md).

### Smart Contract Instructions (`actake_escrow`)

| Instruction | Access | Description |
| :--- | :--- | :--- |
| `create_pool` | Pool Creator | Initializes a commitment Pool PDA + Token Vault PDA supporting both SPL Token (`USDC`) and Token-2022 (`SKR`), configured with `oracle_pubkey`, `treasury`, `stake_amount`, `deadline_unix_ts`, and `protocol_fee_bps`. |
| `join_pool` | Any User | Locks the user's SPL/Token-2022 stake into the Pool Vault PDA via `transfer_checked` and initializes their Participant PDA with a 64-day check-in bitmap. |
| `submit_checkin` | Verified User | Uses Solana `sysvar::instructions` introspection to verify that the immediately preceding instruction is a valid native `Ed25519Program` attestation signed by `pool.oracle_pubkey` over `pool_pda \|\| user_pubkey \|\| day_index \|\| proof_hash`. |
| `settle_and_claim` | Verified Winner | Transfers the winner's principal + proportional slashed bonus directly from the Vault PDA and routes the protocol fee (1.5% USDC / 0% SKR) to the constrained `treasury_token_account`. |
| `sweep_to_treasury` | Permissionless *(Post-Deadline)* | Sweeps forfeited stakes from expired solo commitments or zero-winner pools directly from the Vault PDA into the Actake Fee Treasury. |

---

## 🖼️ Visual Tour

<div align="center">
  <table>
    <tr>
      <td align="center" width="50%">
        <img src="./src/assets/images/geodrops_ar_hunt_visual_1795864407970.jpg" alt="Actake GeoDrops Real-World AR Scavenger Hunt" width="420" />
        <br />
        <strong>GeoDrops Full-Screen Map &amp; Real-World AR</strong>
        <br />
        <sub>Full-screen geofence navigation, live competing hunter dots, and floating 3D AR unlocks</sub>
      </td>
      <td align="center" width="50%">
        <img src="./src/assets/images/brand_ar_studio_showcase_1795864408496.jpg" alt="Actake Brand AR 3D Studio" width="420" />
        <br />
        <strong>Brand AR 3D Studio</strong>
        <br />
        <sub>Sculpted 3D depth brand emblems, AI Image-to-3D monuments &amp; custom .GLB drops</sub>
      </td>
    </tr>
  </table>
  <br />
  <table>
    <tr>
      <td align="center" width="25%">
        <img src="./public/assets/aistudio/Screenshot_2026-11-27-14-32-20-045_com.android.chrome_1b1dc297.jpg" alt="Actake Mobile Vault Dashboard" width="200" />
        <br />
        <strong>Today Vault &amp; Balances</strong>
        <br />
        <sub>Live USDC/SOL toggle &amp; Quick Actions</sub>
      </td>
      <td align="center" width="25%">
        <img src="./src/assets/images/auth_consistency_runner_1795791939979.jpg" alt="Morning Consistency" width="200" />
        <br />
        <strong>Morning Consistency</strong>
        <br />
        <sub>06:00 AM stakes with loud alarms</sub>
      </td>
      <td align="center" width="25%">
        <img src="./src/assets/images/auth_accountability_focus_1795791939217.jpg" alt="Deep Work Accountability" width="200" />
        <br />
        <strong>Live AI Camera Proof</strong>
        <br />
        <sub>Randomized daily object verification</sub>
      </td>
      <td align="center" width="25%">
        <img src="./src/assets/images/auth_streak_sunrise_1795791940392.jpg" alt="Beat The Alarm" width="200" />
        <br />
        <strong>Streak Escrow &amp; Payouts</strong>
        <br />
        <sub>Claim principal + slashed bonus splits</sub>
      </td>
    </tr>
  </table>
</div>

### Ecosystem & Technology Partners

<div align="center">
  <table>
    <tr>
      <td align="center" width="20%">
        <img src="./public/assets/aistudio/logo_pollar_1dbd6a87.webp" alt="Pollar" height="44" />
        <br />
        <strong>Pollar</strong><br />
        <sub>Email, Passkey &amp; Fiat RAMP</sub>
      </td>
      <td align="center" width="20%">
        <img src="https://img.shields.io/badge/SOLANA-Devnet%20%26%20MWA-14F195?style=for-the-badge&logo=solana&logoColor=0B0C10" alt="Solana" />
        <br />
        <strong>Solana &amp; Seeker</strong><br />
        <sub>Seed Vault MWA &amp; SPL</sub>
      </td>
      <td align="center" width="20%">
        <img src="https://img.shields.io/badge/THREE.JS-3D%20AR%20Engine-111114?style=for-the-badge&logo=threedotjs&logoColor=white" alt="Three.js" />
        <br />
        <strong>Three.js &amp; Leaflet</strong><br />
        <sub>PBR 3D AR &amp; Geofences</sub>
      </td>
      <td align="center" width="20%">
        <img src="https://img.shields.io/badge/GEMINI-Vision%2C%203D%20%26%20Voice-4285F4?style=for-the-badge&logo=googlegemini&logoColor=white" alt="Gemini AI" />
        <br />
        <strong>Gemini AI</strong><br />
        <sub>Vision, AI-to-3D &amp; Voice TTS</sub>
      </td>
      <td align="center" width="20%">
        <img src="https://img.shields.io/badge/SUPABASE-PostgreSQL-3ECF8E?style=for-the-badge&logo=supabase&logoColor=white" alt="Supabase" />
        <br />
        <strong>Supabase</strong><br />
        <sub>Pools, Hunts &amp; Live Feeds</sub>
      </td>
    </tr>
  </table>
</div>

---

## 🏗️ Architecture & Verification Loop

```mermaid
sequenceDiagram
    autonumber
    actor User as Explorer / Habit Builder
    participant App as Actake Web / PWA (React 19 + Three.js + Leaflet)
    participant Wallet as Pollar / Seeker MWA / Solflare / Phantom
    participant Server as Express API + Gemini Vision / 3D / TTS + Ed25519 Oracle
    participant Chain as Solana Devnet (Escrow + Ed25519)

    Note over User,Chain: Flow A: Habit Staking & Live Camera Proof
    User->>App: Lock USDC or 0%-fee SKR behind daily alarm
    App->>Wallet: Sign on-chain escrow transfer / join_pool
    Wallet->>Chain: Broadcast confirmed transaction + Solscan receipt
    User->>App: Capture live camera photo when alarm rings
    App->>Server: POST /api/verify/mission (live frame + SHA-256)
    Server-->>App: Gemini Vision PASS + Ed25519 attestation

    Note over User,Chain: Flow B: GeoDrops Full-Screen AR Hunt & Live Competition
    User->>App: Enter full-screen map, opt in to live presence, race rivals to geofence
    App->>Server: WS /ws/hunts-presence (fuzzed ~20m presence & distance sync)
    Server-->>App: Live colored dots + hover/tap distance & hunt tooltips
    User->>App: Open AR Camera & tap floating 3D Chest / Brand Sculpture
    App->>Server: POST /api/hunts/:id/verify-claim (lat, lng, accuracy)
    Server-->>App: Verified Haversine/Polygon proof + Ed25519 serialized tx
    App->>Wallet: One-tap Seeker / Wallet signature → Devnet broadcast
```

---

## ✨ Core Features

- **🌍 Full-Screen GeoDrops AR Scavenger Hunts (`/hunts`)**
  - Edge-to-edge full-screen interactive map with dismissible welcome guide pop-up and collapsed-by-default write-ups, clues, and demo controls.
  - Real-world circle radius (`15m` / `25m` / `50m`) and custom multi-corner polygon geofence mapping.
  - Strictly opt-in `useHighAccuracyGPS`, `useCompassHeading`, and `useARSession` hooks (`isSensorActive` gate) + **Indoor Demo Mode** for desktop/indoor testing.
- **🏁 Live Competing Hunters Presence**
  - Real-time WebSocket presence hub (`/ws/hunts-presence`) displaying opted-in competitors as uniquely colored dots with hover/tap tooltips showing distance to target, active hunt, and race lead/lag, with a **This Hunt / All Hunts** toggle and server-side ~20m safety fuzz.
- **🎨 Brand AR 3D Studio**
  - Drop classic 3D chests, convert any 2D brand image into an extruded **3D Depth Image** (`card`, `medallion`, `cutout`), run **AI Image-to-3D Sculpture** synthesis, or upload an optional binary `.glb` 3D model with live interactive turntable preview.
- **🔐 Unified Cross-Platform Auth**
  - **Pollar Account** (Email, Google, Passkey + Fiat RAMP), **Solana Mobile Wallet Adapter (MWA) & Seeker Connect**, **Wallet Standard Extensions** (Phantom, Solflare, Backpack), and an instant **Browser Devnet Vault**.
- **💳 Live Today Vault & On-Chain Escrow/Treasury Monitors**
  - Real-time USDC/SOL balance toggle with 24h SOL fluctuation, collapsible Quick Actions, and live Escrow & Treasury wallet balance cards with Solscan links in Settings.
- **⏰ Non-Mutable Active Alarms & Tactile Haptic Feedback**
  - Persistent Web Audio & Android `AlarmManager` wake alarms cannot be muted while actively ringing until live Gemini Vision camera verification succeeds, paired with tactile **haptic vibration feedback** on live proof completion and on-chain payout claims.
- **📊 Streamlined Today Deadline Rail & Stats Navigation**
  - Replaced the legacy Community tab with direct **Stats** routing and added a **horizontal scrolling X-axis overlay** on Today that surfaces all personal and joined habit stakes and track pools ranked by nearest deadline first.
- **🪪 Wallet-Bound Explore & Hunts Directory**
  - Every published Hunt, Habit Pool, and Track Pool is bound to its canonical `creatorWallet` and `participantWallets`, featuring **Creator wallet tags**, **`All` / `Created` / `Joined` filters**, newly published cards pinned at the top (`Just Published`), and extended Solana Devnet confirmation auto-retry polling with idempotent transaction deduplication.
- **📱 Dual Solana Mobile APK Distribution**
  - Ships both a native Kotlin + Jetpack Compose app ([`android-app/`](./android-app/)) and a bootstrapped `solana-mobile webshell` Android shell ([`actake-webshell/`](./actake-webshell/)) backed by `/manifest.json`, LNA-safe MWA (`@solana-mobile/wallet-standard-mobile` `v0.7.1`), dedicated `dappStore` signing, and CI `apksigner` verification.

---

## 🧰 Tech Stack

| Layer | Technologies |
| :--- | :--- |
| **Frontend & 3D AR** | React 19, TypeScript, Vite, Tailwind CSS v4, **Three.js** (`GLTFLoader`, `RoomEnvironment` PBR), **Leaflet** (OpenStreetMap geofences), Lucide Icons |
| **Solana & Wallets** | `@solana/web3.js`, `@solana-mobile/seeker-connect-wallet-standard`, `@solana-mobile/wallet-standard-mobile`, `@wallet-standard/app`, `@pollar/react`, Anchor `0.30.1` (Rust) |
| **Backend & Gemini AI** | Node.js, Express, WebSockets (`ws`), `@google/genai` (**Gemini 4 Hydrogen** Vision & Image-to-3D), Node `crypto` Ed25519 Oracle |
| **Database & Hosting** | Supabase PostgreSQL (`supabase/schema.sql`), Vercel |

---

## 🚀 Quick Start & Deployment

### 1. Clone & Install Dependencies

```bash
git clone <your-repo-url>
cd actake
npm install
```

### 2. Configure Environment Variables

Copy `.env.example` to `.env` (or configure in **Vercel → Project Settings → Environment Variables**):

| Variable | Scope | Required | Purpose |
| :--- | :---: | :---: | :--- |
| `GEMINI_API_KEY` | Server | **Yes** | Powers live camera vision oracle, randomized habit challenges, and Brand AI Image-to-3D synthesis. |
| `VITE_POLLAR_API_KEY` | Client | **Recommended** | Publishable Pollar key (add your domain to Allowed Origins in Pollar Dashboard). |
| `ACTAKE_ESCROW_WALLET` / `VITE_ACTAKE_ESCROW_WALLET` | Server + Client | **Recommended** | Public Solana address holding active habit stakes & GeoDrop prize pools. |
| `ACTAKE_TREASURY_WALLET` / `VITE_ACTAKE_TREASURY_WALLET` | Server + Client | **Recommended** | Public Solana address receiving 1.5% USDC fees & 50% solo forfeits. |
| `GEODROP_ORACLE_SECRET_KEY` | Server | Optional | Persistent Ed25519 key for signing GeoDrop location claim attestations. |
| `VITE_ACTAKE_ESCROW_PROGRAM_ID` | Client | Optional | Deployed Solana Devnet Anchor Program ID (leave unset to route stakes directly into `ACTAKE_ESCROW_WALLET`). |
| `SOLANA_RPC_URL` | Server | Optional | Dedicated Solana RPC endpoint (defaults to `https://api.devnet.solana.com`). |
| `ORACLE_PRIVATE_KEY_HEX` | Server | Optional | Persistent 64-char hex Ed25519 seed for deterministic habit check-in attestations. |
| `SUPABASE_URL` & `SUPABASE_SERVICE_ROLE_KEY` | Server | Optional | Persistent PostgreSQL storage for pools, `geo_hunts`, participants & check-ins (`supabase/schema.sql`). |
| `APP_URL` | Server | Optional | Production origin (e.g. `https://actake.vercel.app`) for Solana Blinks & invite links. |

### 3. Run Locally & Build

```bash
npm run dev      # Unified Express + Vite server on http://localhost:3000
npm run lint     # TypeScript strict check
npm run build    # Production bundle
```

---

## 📡 Backend API Reference

| Method | Endpoint | Description |
| :---: | :--- | :--- |
| `GET` | `/manifest.json` & `/manifest.webmanifest` | Web app manifest served as `application/manifest+json` for `solana-mobile webshell` and PWA installability. |
| `GET` | `/api/health` | Server health check & oracle public key status. |
| `GET` | `/api/explore/public` | Live public Explore catalog (Habit Pools, Track Pools, Hunts) with `Cache-Control: no-store` and `?wallet=&scope=all\|created\|joined` filtering. |
| `GET / POST` | `/api/hunts` | Lists public GeoDrops hunts (`?wallet=&scope=all\|created\|joined`) or publishes a new funded geofenced hunt with idempotent funding-tx lookup and optional Brand AR 3D asset. |
| `POST` | `/api/hunts/:id/join` | Registers a hunter wallet into a public GeoDrop hunt. |
| `POST` | `/api/hunts/:id/verify-claim` | Verifies Haversine / polygon geofence proximity + GPS accuracy (`<= 25m`) and returns an Ed25519 Oracle-attested claim transaction. |
| `POST` | `/api/hunts/:id/confirm-claim` | Records a confirmed Devnet unlock receipt and updates remaining drops. |
| `POST` | `/api/hunts/ai-to-3d` | Server-side Gemini 4 Hydrogen conversion of an uploaded 2D brand image into a structured 3D PBR sculpture blueprint. |
| `GET` / `WS` | `/api/hunts/presence` & `/ws/hunts-presence` | Real-time WebSocket presence hub and snapshot endpoint for live competing hunter dots (~20m server privacy fuzz). |
| `POST / GET` | `/api/hunts/assets/glb` & `/api/hunts/assets/:assetId` | Validates (`glTF` v2 magic bytes, `<= 10 MB`), stores, and serves custom brand `.glb` 3D models. |
| `GET` | `/actions.json` | Solana Actions / Blinks discovery manifest. |
| `GET / POST` | `/api/actions/join/:poolId` | Live Solana Blink metadata & transaction builder for joining a squad pool. |
| `POST` | `/api/ai/challenge` | Generates a randomized physical verification prompt excluding recent items. |
| `POST` | `/api/verify/mission` | Verifies live camera frame via Gemini Vision & returns an Ed25519 oracle attestation. |
| `GET` | `/api/solana/price` | Live SOL/USD spot price & 24h percentage fluctuation. |
| `GET` | `/api/solana/tx/:signature` | Real-time Solana Devnet confirmation status, slot, fee breakdown & explorer links. |
| `POST` | `/api/solana/rpc` & `/api/solana/send-tx` | Server-side CORS-free Solana Devnet JSON-RPC proxy and transaction broadcaster. |
| `GET / POST` | `/api/pools` | Lists or creates personal & squad accountability pools with idempotent join-tx deduplication. |
| `GET` | `/api/treasury/summary` | Returns configured escrow/treasury wallets, live Devnet USDC/SOL balances, and fee summary. |

---

## 📁 Project Structure

```text
actake/
├── android-app/                   # Standalone Native Android APK (Kotlin + Jetpack Compose + MWA 2.0 + dappStore signing)
├── actake-webshell/               # Bootstrapped Solana Mobile WebView Shell APK (solana-mobile webshell → actake.vercel.app)
├── programs/actake_escrow/        # Anchor 0.30.1 Rust smart contract + Devnet deploy guide (untouched)
├── public/                        # manifest.json + 192x192, 512x512 & maskable PNG PWA/Webshell icons
├── docs/                          # SOLANA_DAPP_STORE_AND_APK_GUIDE.md & DEMO_VIDEO_SCRIPT.md
├── .github/workflows/             # build-android-apk.yml (Native + Webshell APK CI with apksigner verification)
├── src/
│   ├── components/
│   │   ├── hunts/                 # Full-screen ARHuntViewport, GeofenceMap, ChestModel, BrandArStudio, CreateHuntModal, HuntList
│   │   ├── landing/               # Public ActakeLandingPage, HeroSection, Navbar & Brand AR Showcase
│   │   └── ...                    # HomeView (deadline X-axis rail), MissionsView, SquadsView, HistoryView, SettingsView
│   ├── features/                  # Accountability Track Pools & CreatePoolModal
│   ├── hooks/hunts/               # Opt-in isSensorActive hooks: useHighAccuracyGPS, useCompassHeading, useARSession
│   ├── server/                    # geoDropsStore.ts, supabaseStore.ts, stepStakeStore.ts, solanaOnChain.ts
│   ├── solana/                    # actakeEscrow.ts, walletManager.ts, pollarBridge.ts, registerMwa.ts
│   ├── types/                     # actake.ts, geodrops.ts
│   └── assets/images/             # Editorial consistency, GeoDrops AR & Brand 3D Studio visuals
├── supabase/                      # PostgreSQL schema (pools, participants, check-ins, geo_hunts)
├── server.ts                      # Express API, /manifest.json, Gemini Vision/3D/Voice Oracle, GeoDrops & Solana RPC proxy
└── api/                           # Vercel serverless API entrypoint
```

---

<div align="center">
  <br />
  <strong>Built on Solana Mobile, Anchor, Three.js &amp; Gemini AI</strong>
  <br />
  <a href="https://solscan.io/account/8uRrtkB96cVD7oWctT7AgHAfUR2sT2xRb8bm5Y5Avdz1?cluster=devnet">Inspect Actake Escrow Program on Solscan ↗</a>
  <br /><br />
</div>
