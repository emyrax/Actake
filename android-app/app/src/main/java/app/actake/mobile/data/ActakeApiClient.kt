package app.actake.mobile.data

import app.actake.mobile.BuildConfig
import kotlinx.coroutines.Dispatchers
import kotlinx.coroutines.withContext
import kotlinx.serialization.json.Json
import kotlinx.serialization.json.JsonArray
import kotlinx.serialization.json.JsonElement
import kotlinx.serialization.json.JsonObject
import kotlinx.serialization.json.JsonPrimitive
import kotlinx.serialization.json.booleanOrNull
import kotlinx.serialization.json.buildJsonArray
import kotlinx.serialization.json.buildJsonObject
import kotlinx.serialization.json.contentOrNull
import kotlinx.serialization.json.doubleOrNull
import kotlinx.serialization.json.jsonArray
import kotlinx.serialization.json.jsonObject
import kotlinx.serialization.json.jsonPrimitive
import kotlinx.serialization.json.longOrNull
import kotlinx.serialization.json.put
import okhttp3.MediaType.Companion.toMediaType
import okhttp3.OkHttpClient
import okhttp3.Request
import okhttp3.RequestBody.Companion.toRequestBody
import java.io.IOException
import java.util.concurrent.TimeUnit

class ActakeApiClient(
    private val baseUrl: String = BuildConfig.API_BASE_URL.trimEnd('/')
) {
    private val jsonMediaType = "application/json; charset=utf-8".toMediaType()
    private val json = Json {
        ignoreUnknownKeys = true
        isLenient = true
    }

    private val http = OkHttpClient.Builder()
        .connectTimeout(15, TimeUnit.SECONDS)
        .readTimeout(30, TimeUnit.SECONDS)
        .writeTimeout(30, TimeUnit.SECONDS)
        .build()

    suspend fun fetchDevnetTelemetry(publicKey: String): DevnetTelemetry = withContext(Dispatchers.IO) {
        val slot = runCatching {
            rpcCall("getSlot", buildJsonArray {
                add(buildJsonObject { put("commitment", "confirmed") })
            }).jsonPrimitive.longOrNull ?: 0L
        }.getOrDefault(0L)

        val blockhash = runCatching {
            rpcCall("getLatestBlockhash", buildJsonArray {
                add(buildJsonObject { put("commitment", "confirmed") })
            }).jsonObject["value"]?.jsonObject?.get("blockhash")?.jsonPrimitive?.contentOrNull.orEmpty()
        }.getOrDefault("")

        val solBalance = runCatching {
            val lamports = rpcCall("getBalance", buildJsonArray {
                add(JsonPrimitive(publicKey))
                add(buildJsonObject { put("commitment", "confirmed") })
            }).jsonObject["value"]?.jsonPrimitive?.longOrNull ?: 0L
            lamports / 1_000_000_000.0
        }.getOrDefault(0.0)

        val usdcBalance = fetchSplTokenBalance(publicKey, USDC_DEVNET_MINT)
        val skrBalance = fetchSplTokenBalance(publicKey, SKR_MINT)
        val solPriceUsd = fetchLiveSolPrice()

        DevnetTelemetry(
            slot = slot,
            solBalance = solBalance,
            usdcBalance = usdcBalance,
            skrBalance = skrBalance,
            solPriceUsd = solPriceUsd,
            blockhash = blockhash,
            lastSyncedAtMs = System.currentTimeMillis()
        )
    }

    suspend fun fetchLatestBlockhash(): String = withContext(Dispatchers.IO) {
        rpcCall("getLatestBlockhash", buildJsonArray {
            add(buildJsonObject { put("commitment", "confirmed") })
        }).jsonObject["value"]?.jsonObject?.get("blockhash")?.jsonPrimitive?.contentOrNull
            ?: throw IOException("Unable to fetch recent Devnet blockhash.")
    }

    suspend fun broadcastSignedTransaction(signedTxBase64: String): String = withContext(Dispatchers.IO) {
        val body = buildJsonObject {
            put("signedTransactionBase64", signedTxBase64)
        }.toString()
        val respObj = postJson("/api/solana/send-tx", body).jsonObject
        val sig = respObj["signature"]?.jsonPrimitive?.contentOrNull
        if (!sig.isNullOrBlank()) return@withContext sig
        val err = respObj["error"]?.jsonPrimitive?.contentOrNull ?: "Failed to broadcast transaction."
        throw IOException(err)
    }

    suspend fun fetchLiveSolPrice(): Double? = withContext(Dispatchers.IO) {
        runCatching {
            val obj = getJson("/api/solana/price").jsonObject
            obj["priceUsd"]?.jsonPrimitive?.doubleOrNull
        }.getOrNull()
    }

    suspend fun fetchSystemReadiness(): SystemReadinessDto = withContext(Dispatchers.IO) {
        val obj = getJson("/api/system/readiness").jsonObject
        val gemini = obj["gemini"]?.jsonObject
        val supabase = obj["supabase"]?.jsonObject
        val rpc = obj["solanaRpc"]?.jsonObject
        val escrow = obj["escrowProgram"]?.jsonObject
        val treasury = obj["treasury"]?.jsonObject

        SystemReadinessDto(
            checkedAt = obj["checkedAt"]?.jsonPrimitive?.contentOrNull.orEmpty(),
            geminiConfigured = gemini?.get("configured")?.jsonPrimitive?.booleanOrNull ?: false,
            supabaseMode = supabase?.get("mode")?.jsonPrimitive?.contentOrNull ?: "memory-fallback",
            supabaseReachable = supabase?.get("reachable")?.jsonPrimitive?.booleanOrNull ?: false,
            solanaCluster = rpc?.get("cluster")?.jsonPrimitive?.contentOrNull ?: "devnet",
            solanaReachable = rpc?.get("reachable")?.jsonPrimitive?.booleanOrNull ?: false,
            solanaLiveSlot = rpc?.get("liveSlot")?.jsonPrimitive?.longOrNull,
            escrowProgramId = escrow?.get("programId")?.jsonPrimitive?.contentOrNull
                ?: BuildConfig.ESCROW_PROGRAM_ID,
            escrowWallet = treasury?.get("escrowWallet")?.jsonPrimitive?.contentOrNull,
            treasuryWallet = treasury?.get("treasuryWallet")?.jsonPrimitive?.contentOrNull
        )
    }

    suspend fun registerPoolOnServer(
        title: String,
        creatorPubkey: String,
        categoryId: String,
        environmentHint: String,
        tokenSymbol: String,
        stakeAmount: Double,
        totalDays: Int,
        alarmHour: Int,
        alarmMinute: Int,
        txSignature: String
    ) = withContext(Dispatchers.IO) {
        val payload = buildJsonObject {
            put("title", title)
            put("creatorPubkey", creatorPubkey)
            put("categoryId", categoryId)
            put("environmentHint", environmentHint)
            put("tokenSymbol", tokenSymbol)
            put("poolType", 0)
            put("stakeAmount", stakeAmount)
            put("totalDays", totalDays)
            put("alarmHour", alarmHour)
            put("alarmMinute", alarmMinute)
            put("joinedTxSignature", txSignature)
        }.toString()
        runCatching { postJson("/api/pools", payload) }
    }

    suspend fun requestAiChallenge(
        categoryLabel: String,
        environmentHint: String
    ): AiChallengePrompt = withContext(Dispatchers.IO) {
        val payload = buildJsonObject {
            put("categoryLabel", categoryLabel)
            put("environmentHint", environmentHint)
            put("recentPrompts", JsonArray(emptyList()))
        }.toString()
        val obj = postJson("/api/ai/challenge", payload).jsonObject
        AiChallengePrompt(
            targetPrompt = obj["targetPrompt"]?.jsonPrimitive?.contentOrNull
                ?: "Show a coffee mug or water bottle in bright daylight",
            missionType = obj["missionType"]?.jsonPrimitive?.contentOrNull ?: "photo_proof",
            hint = obj["hint"]?.jsonPrimitive?.contentOrNull.orEmpty()
        )
    }

    suspend fun verifyLiveCameraProof(
        imageBase64Jpeg: String,
        targetPrompt: String,
        habitTitle: String,
        walletPubkey: String,
        poolId: String,
        dayIndex: Int
    ): MissionVerificationResponse = withContext(Dispatchers.IO) {
        val payload = buildJsonObject {
            put("imageBase64", "data:image/jpeg;base64,$imageBase64Jpeg")
            put("targetPrompt", targetPrompt)
            put("habitTitle", habitTitle)
            put("userPubkey", walletPubkey)
            put("poolId", poolId)
            put("dayIndex", dayIndex)
            put("missionType", "photo_proof")
        }.toString()
        val obj = postJson("/api/verify/mission", payload).jsonObject
        MissionVerificationResponse(
            verified = obj["verified"]?.jsonPrimitive?.booleanOrNull ?: false,
            confidence = obj["confidence"]?.jsonPrimitive?.doubleOrNull ?: 0.0,
            reason = obj["reason"]?.jsonPrimitive?.contentOrNull
                ?: obj["error"]?.jsonPrimitive?.contentOrNull
                ?: "Verification complete.",
            proofHash = obj["proofHash"]?.jsonPrimitive?.contentOrNull.orEmpty(),
            oracleSignature = obj["oracleSignature"]?.jsonPrimitive?.contentOrNull.orEmpty(),
            oraclePubkey = obj["oraclePubkey"]?.jsonPrimitive?.contentOrNull.orEmpty()
        )
    }

    suspend fun fetchPublicGeoHunts(): List<GeoHuntDto> = withContext(Dispatchers.IO) {
        val raw = getRaw("/api/hunts")
        json.decodeFromString<GeoHuntsListResponse>(raw).hunts
    }

    suspend fun joinGeoHunt(huntId: String, walletPubkey: String) = withContext(Dispatchers.IO) {
        val payload = buildJsonObject {
            put("walletPubkey", walletPubkey)
        }.toString()
        runCatching { postJson("/api/hunts/$huntId/join", payload) }
    }

    suspend fun verifyGeoDropClaim(
        huntId: String,
        hunterPubkey: String,
        lat: Double,
        lng: Double,
        accuracyMeters: Float,
        simulated: Boolean
    ): VerifyGeoClaimResponse = withContext(Dispatchers.IO) {
        val payload = buildJsonObject {
            put("hunterPubkey", hunterPubkey)
            put("lat", lat)
            put("lng", lng)
            put("accuracyMeters", accuracyMeters.toDouble())
            put("simulated", simulated)
        }.toString()
        val raw = postRaw("/api/hunts/$huntId/verify-claim", payload)
        json.decodeFromString<VerifyGeoClaimResponse>(raw)
    }

    suspend fun confirmGeoDropClaim(
        huntId: String,
        hunterPubkey: String,
        txSignature: String,
        oracleSignature: String
    ): ConfirmGeoClaimResponse = withContext(Dispatchers.IO) {
        val payload = buildJsonObject {
            put("hunterPubkey", hunterPubkey)
            put("txSignature", txSignature)
            put("oracleSignature", oracleSignature)
        }.toString()
        val raw = postRaw("/api/hunts/$huntId/confirm-claim", payload)
        json.decodeFromString<ConfirmGeoClaimResponse>(raw)
    }

    private fun fetchSplTokenBalance(publicKey: String, mint: String): Double {
        return runCatching {
            val result = rpcCall("getTokenAccountsByOwner", buildJsonArray {
                add(JsonPrimitive(publicKey))
                add(buildJsonObject { put("mint", mint) })
                add(buildJsonObject {
                    put("encoding", "jsonParsed")
                    put("commitment", "confirmed")
                })
            }).jsonObject
            val accounts = result["value"]?.jsonArray ?: return 0.0
            var total = 0.0
            for (entry in accounts) {
                val amountObj = entry.jsonObject["account"]?.jsonObject
                    ?.get("data")?.jsonObject
                    ?.get("parsed")?.jsonObject
                    ?.get("info")?.jsonObject
                    ?.get("tokenAmount")?.jsonObject
                val uiAmt = amountObj?.get("uiAmount")?.jsonPrimitive?.doubleOrNull
                    ?: amountObj?.get("uiAmountString")?.jsonPrimitive?.contentOrNull?.toDoubleOrNull()
                    ?: 0.0
                total += uiAmt
            }
            total
        }.getOrDefault(0.0)
    }

    private fun rpcCall(method: String, params: JsonArray): JsonElement {
        val proxyBody = buildJsonObject {
            put("method", method)
            put("params", params)
        }.toString()
        val proxyResult = runCatching {
            val obj = postJson("/api/solana/rpc", proxyBody).jsonObject
            obj["result"] ?: throw IOException(
                obj["error"]?.jsonObject?.get("message")?.jsonPrimitive?.contentOrNull
                    ?: "RPC returned empty result"
            )
        }
        if (proxyResult.isSuccess) return proxyResult.getOrThrow()

        // Direct Devnet RPC resilience fallback
        val directBody = buildJsonObject {
            put("jsonrpc", "2.0")
            put("id", 1)
            put("method", method)
            put("params", params)
        }.toString()
        val request = Request.Builder()
            .url(DIRECT_DEVNET_RPC)
            .post(directBody.toRequestBody(jsonMediaType))
            .build()
        http.newCall(request).execute().use { response ->
            val raw = response.body?.string().orEmpty()
            if (!response.isSuccessful) {
                throw IOException("Devnet RPC failed with HTTP ${response.code}")
            }
            val obj = json.parseToJsonElement(raw).jsonObject
            return obj["result"] ?: throw IOException("Devnet RPC returned no result.")
        }
    }

    private fun getRaw(path: String): String {
        val request = Request.Builder().url("$baseUrl$path").get().build()
        http.newCall(request).execute().use { response ->
            val raw = response.body?.string().orEmpty()
            if (!response.isSuccessful) {
                val msg = extractError(raw) ?: "Request to $path failed (HTTP ${response.code})"
                throw IOException(msg)
            }
            return raw
        }
    }

    private fun postRaw(path: String, body: String): String {
        val request = Request.Builder()
            .url("$baseUrl$path")
            .post(body.toRequestBody(jsonMediaType))
            .build()
        http.newCall(request).execute().use { response ->
            val raw = response.body?.string().orEmpty()
            if (!response.isSuccessful) {
                val msg = extractError(raw) ?: "Request to $path failed (HTTP ${response.code})"
                throw IOException(msg)
            }
            return raw
        }
    }

    private fun getJson(path: String): JsonElement = json.parseToJsonElement(getRaw(path))

    private fun postJson(path: String, body: String): JsonElement =
        json.parseToJsonElement(postRaw(path, body))

    private fun extractError(raw: String): String? {
        return runCatching {
            val obj = json.parseToJsonElement(raw) as? JsonObject
            obj?.get("error")?.jsonPrimitive?.contentOrNull
                ?: obj?.get("message")?.jsonPrimitive?.contentOrNull
        }.getOrNull()
    }

    companion object {
        const val DIRECT_DEVNET_RPC = "https://api.devnet.solana.com"
        const val USDC_DEVNET_MINT = "4zMMC9srt5Ri5X14GAgXhaHii3GnPAEERYPJgZJDncDU"
        const val SKR_MINT = "SKR1111111111111111111111111111111111111111"
    }
}
