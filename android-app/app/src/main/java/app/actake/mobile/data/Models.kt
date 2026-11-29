package app.actake.mobile.data

import kotlinx.serialization.Serializable

@Serializable
data class WalletSession(
    val publicKey: String,
    val walletLabel: String = "Solana Mobile Wallet",
    val authToken: String? = null,
    val cluster: String = "devnet"
)

@Serializable
data class DevnetTelemetry(
    val slot: Long = 0L,
    val solBalance: Double = 0.0,
    val usdcBalance: Double = 0.0,
    val skrBalance: Double = 0.0,
    val solPriceUsd: Double? = null,
    val blockhash: String = "",
    val lastSyncedAtMs: Long = 0L
)

@Serializable
data class LocalStakeCommitment(
    val id: String,
    val title: String,
    val categoryId: String,
    val environmentHint: String,
    val tokenSymbol: String, // "USDC" or "SKR"
    val stakeAmount: Double,
    val totalDays: Int,
    val completedDays: Int = 0,
    val alarmHour: Int,
    val alarmMinute: Int,
    val escrowTxSignature: String,
    val lastCheckinTxSignature: String? = null,
    val createdAtIso: String
)

@Serializable
data class AiChallengePrompt(
    val targetPrompt: String,
    val missionType: String = "photo_proof",
    val hint: String = ""
)

@Serializable
data class MissionVerificationResponse(
    val verified: Boolean = false,
    val confidence: Double = 0.0,
    val reason: String = "",
    val proofHash: String = "",
    val oracleSignature: String = "",
    val oraclePubkey: String = ""
)

@Serializable
data class GeoPointDto(
    val lat: Double,
    val lng: Double
)

@Serializable
data class GeoHuntDto(
    val id: String,
    val title: String,
    val landmarkName: String = "",
    val loreHint: String = "",
    val creatorWallet: String = "",
    val huntEscrowPubkey: String = "",
    val tokenSymbol: String = "USDC",
    val totalPoolAmount: Double = 0.0,
    val totalChests: Int = 1,
    val claimsRemaining: Int = 0,
    val rewardPerChest: Double = 0.0,
    val targetLat: Double = 0.0,
    val targetLng: Double = 0.0,
    val radiusMeters: Int = 25,
    val geofencePolygon: List<GeoPointDto> = emptyList(),
    val participants: List<String> = emptyList(),
    val claimedBy: List<String> = emptyList(),
    val createdAt: String = ""
)

@Serializable
data class GeoHuntsListResponse(
    val storageMode: String = "memory",
    val hunts: List<GeoHuntDto> = emptyList()
)

@Serializable
data class VerifyGeoClaimResponse(
    val verified: Boolean = false,
    val distanceMeters: Double = 0.0,
    val oracleSignature: String = "",
    val serializedTransactionBase64: String? = null,
    val message: String? = null,
    val error: String? = null
)

@Serializable
data class ConfirmGeoClaimResponse(
    val ok: Boolean = false,
    val hunt: GeoHuntDto? = null,
    val explorerUrl: String? = null,
    val solscanUrl: String? = null,
    val error: String? = null
)

@Serializable
data class SystemReadinessDto(
    val checkedAt: String = "",
    val geminiConfigured: Boolean = false,
    val supabaseMode: String = "memory-fallback",
    val supabaseReachable: Boolean = false,
    val solanaCluster: String = "devnet",
    val solanaReachable: Boolean = false,
    val solanaLiveSlot: Long? = null,
    val escrowProgramId: String = "",
    val escrowWallet: String? = null,
    val treasuryWallet: String? = null
)

data class SensorNavigationSnapshot(
    val sensorsActive: Boolean = false,
    val indoorDemoMode: Boolean = false,
    val currentLat: Double? = null,
    val currentLng: Double? = null,
    val accuracyMeters: Float = 99f,
    val compassHeadingDeg: Float = 0f,
    val distanceToTargetMeters: Double? = null,
    val bearingToTargetDeg: Float = 0f,
    val insideGeofence: Boolean = false
)
