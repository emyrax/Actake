package app.actake.mobile.solana

import android.net.Uri
import android.util.Base64
import app.actake.mobile.BuildConfig
import app.actake.mobile.data.WalletSession
import com.solana.mobilewalletadapter.clientlib.ActivityResultSender
import com.solana.mobilewalletadapter.clientlib.Blockchain
import com.solana.mobilewalletadapter.clientlib.ConnectionIdentity
import com.solana.mobilewalletadapter.clientlib.MobileWalletAdapter
import com.solana.mobilewalletadapter.clientlib.TransactionResult

/**
 * Native Solana Mobile Wallet Adapter (MWA 2.0) controller (Devnet primary, Mainnet-Beta ready).
 * Works natively with Solana Seeker Seed Vault, Solflare Mobile, Phantom, and Backpack.
 */
class SolanaMwaManager(
    identityUri: String = BuildConfig.API_BASE_URL,
    iconPath: String = "/pwa-192x192.png",
    identityName: String = "Actake",
    private val targetCluster: String = BuildConfig.SOLANA_CLUSTER
) {
    private val normalizedCluster: String = when (targetCluster.trim().lowercase()) {
        "mainnet", "mainnet-beta" -> "mainnet-beta"
        else -> "devnet"
    }

    private val adapter = MobileWalletAdapter(
        connectionIdentity = ConnectionIdentity(
            identityUri = Uri.parse(identityUri),
            iconUri = Uri.parse(iconPath),
            identityName = identityName
        )
    ).apply {
        blockchain = if (normalizedCluster == "mainnet-beta") {
            Blockchain.Solana.Mainnet
        } else {
            Blockchain.Solana.Devnet
        }
    }

    suspend fun connect(
        sender: ActivityResultSender,
        cachedAuthToken: String? = null
    ): Result<WalletSession> {
        adapter.authToken = cachedAuthToken
        return when (val result = adapter.connect(sender)) {
            is TransactionResult.Success -> {
                val auth = result.authResult
                val account = auth.accounts.firstOrNull()
                    ?: return Result.failure(IllegalStateException("Wallet returned no Solana accounts."))
                val pubkeyBase58 = Base58Codec.encode(account.publicKey)
                val label = account.accountLabel?.takeIf { it.isNotBlank() }
                    ?: auth.walletUriBase?.host
                    ?: "Solana Mobile Wallet"
                Result.success(
                    WalletSession(
                        publicKey = pubkeyBase58,
                        walletLabel = label,
                        authToken = auth.authToken,
                        cluster = normalizedCluster
                    )
                )
            }
            is TransactionResult.NoWalletFound -> Result.failure(
                IllegalStateException(
                    "No MWA-compatible Solana wallet found on this device. Install Solflare, Phantom, or use Solana Seeker Seed Vault."
                )
            )
            is TransactionResult.Failure -> Result.failure(
                IllegalStateException(result.e.message ?: "Wallet authorization was cancelled.")
            )
        }
    }

    suspend fun disconnect(sender: ActivityResultSender, authToken: String?) {
        adapter.authToken = authToken
        runCatching { adapter.disconnect(sender) }
    }

    /**
     * Signs a serialized Solana transaction on-device via MWA and returns the signed raw transaction
     * encoded as Base64 ready for Devnet broadcast via /api/solana/send-tx.
     */
    suspend fun signTransactionBytes(
        sender: ActivityResultSender,
        unsignedTxBytes: ByteArray,
        cachedAuthToken: String?
    ): Result<Pair<String, String?>> {
        adapter.authToken = cachedAuthToken
        return when (
            val result = adapter.transact(sender) { authResult ->
                val signed = signTransactions(arrayOf(unsignedTxBytes))
                val txBytes = signed.signedPayloads.firstOrNull()
                    ?: throw IllegalStateException("Wallet returned no signed transaction payload.")
                Pair(
                    Base64.encodeToString(txBytes, Base64.NO_WRAP),
                    authResult.authToken
                )
            }
        ) {
            is TransactionResult.Success -> Result.success(result.payload)
            is TransactionResult.NoWalletFound -> Result.failure(
                IllegalStateException("No MWA wallet installed to sign this Devnet transaction.")
            )
            is TransactionResult.Failure -> Result.failure(
                IllegalStateException(result.e.message ?: "Transaction signature rejected in wallet.")
            )
        }
    }

    /**
     * Signs a Base64-encoded serialized transaction (e.g., GeoDrop Ed25519 Oracle claim tx) via MWA.
     */
    suspend fun signBase64Transaction(
        sender: ActivityResultSender,
        unsignedTxBase64: String,
        cachedAuthToken: String?
    ): Result<Pair<String, String?>> {
        val rawBytes = runCatching { Base64.decode(unsignedTxBase64, Base64.DEFAULT) }
            .getOrElse { return Result.failure(IllegalArgumentException("Invalid Base64 transaction payload.")) }
        return signTransactionBytes(sender, rawBytes, cachedAuthToken)
    }
}
