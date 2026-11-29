import java.util.Properties

plugins {
    id("com.android.application")
    id("org.jetbrains.kotlin.android")
    id("org.jetbrains.kotlin.plugin.compose")
    id("org.jetbrains.kotlin.plugin.serialization")
}

val localProps = Properties().apply {
    val propsFile = rootProject.file("keystore.properties")
    if (propsFile.exists()) {
        propsFile.inputStream().use { load(it) }
    }
}

fun readConfig(name: String, defaultValue: String = ""): String {
    return (System.getenv(name)
        ?: providers.gradleProperty(name).orNull
        ?: localProps.getProperty(name)
        ?: defaultValue).trim()
}

fun readConfigAny(names: List<String>, defaultValue: String = ""): String {
    for (name in names) {
        val value = readConfig(name, "")
        if (value.isNotEmpty()) return value
    }
    return defaultValue
}

// Dedicated Solana dApp Store signing key (MUST be separate from any Google Play signing key)
val dappStoreKeystorePath = readConfigAny(
    listOf("SOLANA_MOBILE_KEYSTORE_PATH", "DAPP_STORE_KEYSTORE_FILE", "ANDROID_KEYSTORE_FILE")
)
val dappStoreKeystorePassword = readConfigAny(
    listOf("SOLANA_MOBILE_KEYSTORE_PASSWORD", "DAPP_STORE_KEYSTORE_PASSWORD", "ANDROID_KEYSTORE_PASSWORD")
)
val dappStoreKeyAlias = readConfigAny(
    listOf("SOLANA_MOBILE_KEY_ALIAS", "DAPP_STORE_KEY_ALIAS", "ANDROID_KEY_ALIAS")
)
val dappStoreKeyPassword = readConfigAny(
    listOf("SOLANA_MOBILE_KEY_PASSWORD", "DAPP_STORE_KEY_PASSWORD", "ANDROID_KEY_PASSWORD")
)
val dappStoreKeystoreFile = if (dappStoreKeystorePath.isNotEmpty()) {
    val direct = file(dappStoreKeystorePath)
    if (direct.exists()) direct else rootProject.file(dappStoreKeystorePath)
} else {
    null
}
val hasDappStoreSigning =
    dappStoreKeystoreFile != null &&
        dappStoreKeystoreFile.exists() &&
        dappStoreKeystorePassword.isNotEmpty() &&
        dappStoreKeyAlias.isNotEmpty() &&
        dappStoreKeyPassword.isNotEmpty()

val apiBaseUrl = readConfig("ACTAKE_API_BASE_URL", "https://actake.vercel.app").trimEnd('/')
val solanaCluster = readConfig("ACTAKE_SOLANA_CLUSTER", "devnet").lowercase()
val escrowProgramId = readConfig(
    "ACTAKE_ESCROW_PROGRAM_ID",
    "8uRrtkB96cVD7oWctT7AgHAfUR2sT2xRb8bm5Y5Avdz1"
)
val escrowWallet = readConfig("ACTAKE_ESCROW_WALLET", "")
val appVersionCode = readConfigAny(
    listOf("SOLANA_MOBILE_VERSION_CODE", "ACTAKE_VERSION_CODE"),
    "1"
).toIntOrNull()?.coerceAtLeast(1) ?: 1
val appVersionName = readConfigAny(
    listOf("SOLANA_MOBILE_VERSION_NAME", "ACTAKE_VERSION_NAME"),
    "1.0.0"
)

android {
    namespace = "app.actake.mobile"
    compileSdk = 35

    defaultConfig {
        applicationId = "app.actake.mobile"
        minSdk = 26
        targetSdk = 35
        versionCode = appVersionCode
        versionName = appVersionName

        testInstrumentationRunner = "androidx.test.runner.AndroidJUnitRunner"
        vectorDrawables {
            useSupportLibrary = true
        }

        // Solana dApp Store requires arm64-v8a support
        ndk {
            abiFilters += listOf("arm64-v8a", "armeabi-v7a")
        }

        buildConfigField("String", "API_BASE_URL", "\"$apiBaseUrl\"")
        buildConfigField("String", "ESCROW_PROGRAM_ID", "\"$escrowProgramId\"")
        buildConfigField("String", "ESCROW_WALLET", "\"$escrowWallet\"")
        buildConfigField("String", "SOLANA_CLUSTER", "\"$solanaCluster\"")
    }

    signingConfigs {
        if (hasDappStoreSigning) {
            create("dappStore") {
                storeFile = dappStoreKeystoreFile
                storePassword = dappStoreKeystorePassword
                keyAlias = dappStoreKeyAlias
                keyPassword = dappStoreKeyPassword
                enableV1Signing = true
                enableV2Signing = true
                enableV3Signing = true
            }
        }
    }

    buildTypes {
        release {
            isMinifyEnabled = true
            isShrinkResources = true
            if (hasDappStoreSigning) {
                signingConfig = signingConfigs.getByName("dappStore")
            }
            proguardFiles(
                getDefaultProguardFile("proguard-android-optimize.txt"),
                "proguard-rules.pro"
            )
        }
        debug {
            isMinifyEnabled = false
        }
    }

    compileOptions {
        sourceCompatibility = JavaVersion.VERSION_17
        targetCompatibility = JavaVersion.VERSION_17
    }

    kotlinOptions {
        jvmTarget = "17"
    }

    buildFeatures {
        compose = true
        buildConfig = true
    }

    packaging {
        resources {
            excludes += "/META-INF/{AL2.0,LGPL2.1}"
        }
    }
}

dependencies {
    val composeBom = platform("androidx.compose:compose-bom:2024.12.01")
    implementation(composeBom)
    androidTestImplementation(composeBom)

    implementation("androidx.core:core-ktx:1.15.0")
    implementation("androidx.lifecycle:lifecycle-runtime-ktx:2.8.7")
    implementation("androidx.lifecycle:lifecycle-runtime-compose:2.8.7")
    implementation("androidx.lifecycle:lifecycle-viewmodel-compose:2.8.7")
    implementation("androidx.activity:activity-compose:1.9.3")

    // Jetpack Compose Material 3
    implementation("androidx.compose.ui:ui")
    implementation("androidx.compose.ui:ui-graphics")
    implementation("androidx.compose.ui:ui-tooling-preview")
    implementation("androidx.compose.material3:material3")
    implementation("androidx.compose.material:material-icons-extended")

    // Solana Mobile Stack & Mobile Wallet Adapter 2.0
    implementation("com.solanamobile:mobile-wallet-adapter-clientlib-ktx:2.0.7")
    implementation("com.solanamobile:web3-solana:0.2.5")
    implementation("com.solanamobile:rpc-core:0.2.7")
    implementation("io.github.funkatronics:multimult:0.2.3")

    // Native CameraX for Live Anti-Cheat Proof & AR GeoDrops Overlay
    val cameraXVersion = "1.4.1"
    implementation("androidx.camera:camera-core:$cameraXVersion")
    implementation("androidx.camera:camera-camera2:$cameraXVersion")
    implementation("androidx.camera:camera-lifecycle:$cameraXVersion")
    implementation("androidx.camera:camera-view:$cameraXVersion")

    // Native GPS Location & OpenStreetMap Geofence Map
    implementation("com.google.android.gms:play-services-location:21.3.0")
    implementation("org.osmdroid:osmdroid-android:6.1.20")

    // Encrypted Storage, Networking & Coroutines
    implementation("androidx.security:security-crypto:1.1.0-alpha06")
    implementation("com.squareup.okhttp3:okhttp:4.12.0")
    implementation("org.jetbrains.kotlinx:kotlinx-coroutines-android:1.9.0")
    implementation("org.jetbrains.kotlinx:kotlinx-serialization-json:1.7.3")

    debugImplementation("androidx.compose.ui:ui-tooling")
}
