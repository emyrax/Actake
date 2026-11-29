# Actake — Under-3-Minute Dev3Pack Hackathon Demo Script (2:45)

Target length: **2 minutes 45 seconds** (strictly under the 3-minute hackathon limit).
Record vertically on a real Android phone or Solana Seeker (with screen recording + crisp mic narration), plus one quick browser cut to Solscan Devnet and `https://actake.vercel.app`.

---

## Pre-Recording 2-Minute Prep

1. Install `actake-android-release.apk` (or debug APK) on an Android phone / Solana Seeker with **Solflare Mobile** or **Seed Vault** switched to **Solana Devnet** and funded with at least `0.2 Devnet SOL`.
2. Open `https://actake.vercel.app` in a desktop tab for the final live-web parity shot.
3. Have one physical object ready on your desk (e.g., coffee mug or water bottle) for the live CameraX AI proof capture.
4. Keep volume on so the judge briefly hears the native Android alarm ring and immediately silence upon verification.

---

## Timestamped Storyboard & Voiceover

### 0:00 – 0:25 | Hook & Native Android Intro (25s)
- **Visual:** Launch the native **Actake** Android app from the Android home screen. Show the crisp native Compose onboarding screen (no browser chrome, no WebView).
- **Voiceover:**
  > "Habit apps fail because tapping snooze costs zero dollars. Meet **Actake** — a ground-up native Kotlin and Jetpack Compose Android app built for Solana Mobile that puts real skin in the game behind your daily habits and turns physical locations into on-chain AR GeoDrops."

### 0:25 – 0:55 | MWA 2.0 Sign-In & Live Devnet Vault (30s)
- **Visual:** Tap **Connect Mobile Wallet (MWA)** → Solflare / Seeker Seed Vault native bottom sheet pops up → Approve on `solana:devnet` → Land on **Actake Vault** showing live Devnet SOL, USDC, SKR balances and current Devnet slot.
- **Voiceover:**
  > "Authentication uses the native Solana Mobile Wallet Adapter 2.0 SDK directly on Devnet. In one tap, Actake authorizes our mobile wallet, caches the session in EncryptedSharedPreferences, and syncs live Devnet SOL, USDC, and zero-fee SKR balances."

### 0:55 – 1:45 | Habit Stake, Loud Native Alarm & Live CameraX Proof (50s)
- **Visual:**
  1. Tap **New Stake** → set `06:30 AM Wake & Hydrate`, select `USDC` (or `SKR 0% Fee`), tap **Lock Stake & Schedule Alarm** → sign via MWA → toast confirms Devnet tx + Android alarm scheduled.
  2. Tap **Test Alarm** on the newly created stake card → native Android alarm sounds + full-screen **CameraX** live viewfinder opens with a randomized target from Gemini AI (no gallery upload option!).
  3. Point rear camera at the mug/bottle → tap **Capture Live CameraX Proof** → Gemini Vision verifies the live photo and **immediately silences the alarm**.
  4. Tap **Sign & Broadcast Proof on Solana Devnet** → sign via MWA → tap **Inspect Proof on Solscan Devnet** to show the confirmed transaction.
- **Voiceover:**
  > "Let's lock a daily habit stake on Devnet. Signing via MWA broadcasts our commitment on-chain and schedules a native Android AlarmManager cutoff. When the alarm fires, it rings loudly and refuses to quit until we beat an anti-cheat challenge. Actake generates a fresh randomized target, captures a live CameraX frame — never a gallery upload — verifies it through our Gemini Vision and Ed25519 Oracle, silences the alarm, and records our proof directly on Solana Devnet."

### 1:45 – 2:25 | GeoDrops Outdoor Map, GPS/Compass & AR Claim (40s)
- **Visual:**
  1. Tap **Hunts** in the bottom navigation bar → show the native **osmdroid** OpenStreetMap canvas with highlighted orange geofence ring and active GeoDrop cards.
  2. Tap **Enable GPS** (or **Indoor Demo** slider when filming indoors) → slide distance inside the `25m` radius so the compass lock turns emerald.
  3. Tap **Open AR Camera & Claim** → live CameraX AR overlay opens with the floating pulsing drop target → tap the floating target → MWA signs the Ed25519-attested Devnet claim transaction → tap **View Claim Receipt on Solscan**.
- **Voiceover:**
  > "Switching to the **Hunts** tab, Actake brings real-world GeoDrops to Solana Mobile. Users explore geofenced drops on a native map with opt-in FusedLocationProvider GPS and hardware compass tracking — or Indoor Demo mode for desk testing. Once inside the zone, opening the native AR camera reveals the floating drop. One tap verifies our coordinates against the Ed25519 Oracle and claims the reward via MWA."

### 2:25 – 2:45 | Diagnostics, Live Web Parity & Closing (20s)
- **Visual:** Tap **Settings** → show live Devnet slot, deployed Escrow Program ID, and Solscan link. Cut briefly (5s) to `https://actake.vercel.app` showing the companion live web demo synced with the same backend.
- **Voiceover:**
  > "Everything is verifiable on Solana Devnet via our Diagnostics tab and Solscan, backed by our open-source Anchor escrow contract and live companion web demo at `actake.vercel.app`. Actake is built natively for Solana Mobile — thank you!"
