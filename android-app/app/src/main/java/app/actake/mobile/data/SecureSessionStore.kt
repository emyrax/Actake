package app.actake.mobile.data

import android.content.Context
import android.content.SharedPreferences
import androidx.security.crypto.EncryptedSharedPreferences
import androidx.security.crypto.MasterKey
import kotlinx.serialization.encodeToString
import kotlinx.serialization.json.Json

class SecureSessionStore(context: Context) {
    private val json = Json {
        ignoreUnknownKeys = true
        encodeDefaults = true
    }

    private var isEncryptedStorage: Boolean = true

    private val prefs: SharedPreferences = runCatching {
        val masterKey = MasterKey.Builder(context)
            .setKeyScheme(MasterKey.KeyScheme.AES256_GCM)
            .build()
        EncryptedSharedPreferences.create(
            context,
            "actake_secure_vault_v1",
            masterKey,
            EncryptedSharedPreferences.PrefKeyEncryptionScheme.AES256_SIV,
            EncryptedSharedPreferences.PrefValueEncryptionScheme.AES256_GCM
        )
    }.getOrElse {
        isEncryptedStorage = false
        // Fallback strictly for emulators without Android Keystore hardware support;
        // authToken is never persisted when hardware encryption is unavailable.
        context.getSharedPreferences("actake_fallback_vault_v1", Context.MODE_PRIVATE)
    }

    fun loadWalletSession(): WalletSession? {
        val raw = prefs.getString(KEY_WALLET_SESSION, null) ?: return null
        return runCatching { json.decodeFromString<WalletSession>(raw) }.getOrNull()
    }

    fun saveWalletSession(session: WalletSession) {
        val safeSession = if (isEncryptedStorage) session else session.copy(authToken = null)
        prefs.edit().putString(KEY_WALLET_SESSION, json.encodeToString(safeSession)).apply()
    }

    fun clearWalletSession() {
        prefs.edit().remove(KEY_WALLET_SESSION).apply()
    }

    fun loadCommitments(walletPubkey: String): List<LocalStakeCommitment> {
        val raw = prefs.getString("$KEY_COMMITMENTS_PREFIX$walletPubkey", null) ?: return emptyList()
        return runCatching { json.decodeFromString<List<LocalStakeCommitment>>(raw) }
            .getOrDefault(emptyList())
    }

    fun saveCommitments(walletPubkey: String, commitments: List<LocalStakeCommitment>) {
        prefs.edit()
            .putString("$KEY_COMMITMENTS_PREFIX$walletPubkey", json.encodeToString(commitments))
            .apply()
    }

    companion object {
        private const val KEY_WALLET_SESSION = "wallet_session"
        private const val KEY_COMMITMENTS_PREFIX = "commitments_"
    }
}
