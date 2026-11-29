package app.actake.mobile.viewmodel

import android.app.Application
import android.content.Context
import androidx.lifecycle.AndroidViewModel
import androidx.lifecycle.viewModelScope
import app.actake.mobile.BuildConfig
import app.actake.mobile.alarm.AlarmToneController
import app.actake.mobile.alarm.HabitAlarmScheduler
import app.actake.mobile.data.ActakeApiClient
import app.actake.mobile.data.AiChallengePrompt
import app.actake.mobile.data.DevnetTelemetry
import app.actake.mobile.data.GeoHuntDto
import app.actake.mobile.data.LocalStakeCommitment
import app.actake.mobile.data.MissionVerificationResponse
import app.actake.mobile.data.SecureSessionStore
import app.actake.mobile.data.SensorNavigationSnapshot
import app.actake.mobile.data.SystemReadinessDto
import app.actake.mobile.data.WalletSession
import app.actake.mobile.sensors.LocationCompassManager
import app.actake.mobile.solana.SolanaLegacyTxBuilder
import app.actake.mobile.solana.SolanaMwaManager
import com.solana.mobilewalletadapter.clientlib.ActivityResultSender
import kotlinx.coroutines.flow.MutableStateFlow
import kotlinx.coroutines.flow.StateFlow
import kotlinx.coroutines.flow.asStateFlow
import kotlinx.coroutines.flow.update
import kotlinx.coroutines.launch
import java.time.Instant
import java.util.UUID
import kotlin.math.cos

enum class AppTab { VAULT, HUNTS, SETTINGS }

data class ProofChallengeState(
    val commitment: LocalStakeCommitment,
    val fromAlarm: Boolean = false,
    val loadingPrompt: Boolean = true,
    val prompt: AiChallengePrompt? = null,
    val verifying: Boolean = false,
    val result: MissionVerificationResponse? = null,
    val broadcasting: Boolean = false,
    val confirmedTxSignature: String? = null,
    val error: String? = null
)

data class ActakeUiState(
    val wallet: WalletSession? = null,
    val activeTab: AppTab = AppTab.VAULT,
    val connectingWallet: Boolean = false,
    val syncingDevnet: Boolean = false,
    val telemetry: DevnetTelemetry = DevnetTelemetry(),
    val commitments: List<LocalStakeCommitment> = emptyList(),
    val creatingStake: Boolean = false,
    val activeProof: ProofChallengeState? = null,
    val hunts: List<GeoHuntDto> = emptyList(),
    val loadingHunts: Boolean = false,
    val selectedHuntId: String? = null,
    val navSnapshot: SensorNavigationSnapshot = SensorNavigationSnapshot(),
    val arOverlayOpen: Boolean = false,
    val claimingGeoDrop: Boolean = false,
    val lastGeoClaimSignature: String? = null,
    val readiness: SystemReadinessDto? = null,
    val loadingReadiness: Boolean = false,
    val bannerMessage: String? = null,
    val bannerIsError: Boolean = false
) {
    val selectedHunt: GeoHuntDto?
        get() = hunts.firstOrNull { it.id == selectedHuntId } ?: hunts.firstOrNull()
}

class ActakeViewModel(application: Application) : AndroidViewModel(application) {
    private val appContext: Context = application.applicationContext
    private val store = SecureSessionStore(appContext)
    private val api = ActakeApiClient()
    private val mwa = SolanaMwaManager()
    private val sensorManager = LocationCompassManager(appContext)

    private val _uiState = MutableStateFlow(ActakeUiState())
    val uiState: StateFlow<ActakeUiState> = _uiState.asStateFlow()

    init {
        val restored = store.loadWalletSession()
        if (restored != null) {
            val savedCommitments = store.loadCommitments(restored.publicKey)
            _uiState.update { it.copy(wallet = restored, commitments = savedCommitments) }
            syncDevnet()
            refreshHunts()
            refreshReadiness()
        } else {
            refreshHunts()
            refreshReadiness()
        }
    }

    fun selectTab(tab: AppTab) {
        _uiState.update { it.copy(activeTab = tab) }
        if (tab == AppTab.HUNTS && _uiState.value.hunts.isEmpty()) {
            refreshHunts()
        } else if (tab == AppTab.SETTINGS) {
            refreshReadiness()
        }
    }

    fun clearBanner() {
        _uiState.update { it.copy(bannerMessage = null, bannerIsError = false) }
    }

    private fun showBanner(message: String, isError: Boolean = false) {
        _uiState.update { it.copy(bannerMessage = message, bannerIsError = isError) }
    }

    fun connectWallet(sender: ActivityResultSender) {
        viewModelScope.launch {
            _uiState.update { it.copy(connectingWallet = true, bannerMessage = null) }
            val existingToken = _uiState.value.wallet?.authToken
            val result = mwa.connect(sender, existingToken)
            result.onSuccess { session ->
                store.saveWalletSession(session)
                val commitments = store.loadCommitments(session.publicKey)
                _uiState.update {
                    it.copy(
                        wallet = session,
                        commitments = commitments,
                        connectingWallet = false
                    )
                }
                showBanner("Connected ${session.walletLabel} on Solana Devnet")
                syncDevnet()
                refreshHunts()
                refreshReadiness()
            }.onFailure { err ->
                _uiState.update { it.copy(connectingWallet = false) }
                showBanner(err.message ?: "Could not connect mobile wallet.", isError = true)
            }
        }
    }

    fun disconnectWallet(sender: ActivityResultSender) {
        viewModelScope.launch {
            val current = _uiState.value.wallet
            stopSensors()
            AlarmToneController.stop()
            if (current != null) {
                mwa.disconnect(sender, current.authToken)
            }
            store.clearWalletSession()
            _uiState.update {
                it.copy(
                    wallet = null,
                    commitments = emptyList(),
                    activeProof = null,
                    arOverlayOpen = false,
                    telemetry = DevnetTelemetry()
                )
            }
        }
    }

    fun syncDevnet() {
        val pubkey = _uiState.value.wallet?.publicKey ?: return
        viewModelScope.launch {
            _uiState.update { it.copy(syncingDevnet = true) }
            runCatching { api.fetchDevnetTelemetry(pubkey) }
                .onSuccess { telemetry ->
                    _uiState.update { it.copy(telemetry = telemetry, syncingDevnet = false) }
                }
                .onFailure { err ->
                    _uiState.update { it.copy(syncingDevnet = false) }
                    showBanner(err.message ?: "Devnet sync failed.", isError = true)
                }
        }
    }

    fun refreshReadiness() {
        viewModelScope.launch {
            _uiState.update { it.copy(loadingReadiness = true) }
            runCatching { api.fetchSystemReadiness() }
                .onSuccess { report ->
                    _uiState.update { it.copy(readiness = report, loadingReadiness = false) }
                }
                .onFailure {
                    _uiState.update { it.copy(loadingReadiness = false) }
                }
        }
    }

    fun createHabitStake(
        sender: ActivityResultSender,
        title: String,
        categoryId: String,
        environmentHint: String,
        tokenSymbol: String,
        stakeAmount: Double,
        totalDays: Int,
        alarmHour: Int,
        alarmMinute: Int
    ) {
        val session = _uiState.value.wallet ?: return
        val cleanTitle = title.trim().ifEmpty { "Daily Accountability Stake" }
        val safeAmount = stakeAmount.coerceAtLeast(1.0)
        val safeDays = totalDays.coerceIn(1, 365)

        viewModelScope.launch {
            _uiState.update { it.copy(creatingStake = true) }
            runCatching {
                val blockhash = api.fetchLatestBlockhash()
                val configuredEscrow = _uiState.value.readiness?.escrowWallet?.takeIf { it.isNotBlank() }
                    ?: BuildConfig.ESCROW_WALLET.takeIf { it.isNotBlank() }
                    ?: session.publicKey

                val solPrice = _uiState.value.telemetry.solPriceUsd ?: 150.0
                val lamports = ((safeAmount / solPrice) * 1_000_000_000.0).toLong()
                    .coerceAtLeast(1_000_000L) // minimum 0.001 SOL rent-exempt safe transfer
                    .coerceAtMost(50_000_000L) // cap demo Devnet stake to 0.05 SOL max

                val memo = "ACTAKE|STAKE|$tokenSymbol|$safeAmount|${safeDays}d|${cleanTitle.take(32)}"
                val unsignedTx = SolanaLegacyTxBuilder.buildSolTransferWithMemoTransaction(
                    feePayerPubkey = session.publicKey,
                    destinationPubkey = configuredEscrow,
                    lamports = lamports,
                    recentBlockhash = blockhash,
                    memoText = memo
                )

                val (signedBase64, updatedToken) = mwa
                    .signTransactionBytes(sender, unsignedTx, session.authToken)
                    .getOrThrow()

                if (!updatedToken.isNullOrBlank() && updatedToken != session.authToken) {
                    val refreshed = session.copy(authToken = updatedToken)
                    store.saveWalletSession(refreshed)
                    _uiState.update { it.copy(wallet = refreshed) }
                }

                val txSignature = api.broadcastSignedTransaction(signedBase64)

                api.registerPoolOnServer(
                    title = cleanTitle,
                    creatorPubkey = session.publicKey,
                    categoryId = categoryId,
                    environmentHint = environmentHint,
                    tokenSymbol = tokenSymbol,
                    stakeAmount = safeAmount,
                    totalDays = safeDays,
                    alarmHour = alarmHour,
                    alarmMinute = alarmMinute,
                    txSignature = txSignature
                )

                val newCommitment = LocalStakeCommitment(
                    id = "mobile-${UUID.randomUUID().toString().take(8)}",
                    title = cleanTitle,
                    categoryId = categoryId,
                    environmentHint = environmentHint,
                    tokenSymbol = tokenSymbol,
                    stakeAmount = safeAmount,
                    totalDays = safeDays,
                    completedDays = 0,
                    alarmHour = alarmHour,
                    alarmMinute = alarmMinute,
                    escrowTxSignature = txSignature,
                    createdAtIso = Instant.now().toString()
                )

                HabitAlarmScheduler.scheduleCommitmentAlarm(appContext, newCommitment)

                val updatedList = listOf(newCommitment) + _uiState.value.commitments
                store.saveCommitments(session.publicKey, updatedList)
                _uiState.update {
                    it.copy(
                        commitments = updatedList,
                        creatingStake = false
                    )
                }
                showBanner("Stake locked on Devnet & alarm scheduled for %02d:%02d".format(alarmHour, alarmMinute))
                syncDevnet()
            }.onFailure { err ->
                _uiState.update { it.copy(creatingStake = false) }
                showBanner(err.message ?: "Unable to sign stake on Devnet.", isError = true)
            }
        }
    }

    fun launchAlarmProofForPoolId(poolId: String) {
        val found = _uiState.value.commitments.firstOrNull { it.id == poolId }
            ?: _uiState.value.commitments.firstOrNull()
            ?: LocalStakeCommitment(
                id = poolId,
                title = "Morning Accountability Alarm",
                categoryId = "morning_wakeup",
                environmentHint = "Bathroom sink, coffee mug, or bright window",
                tokenSymbol = "USDC",
                stakeAmount = 10.0,
                totalDays = 7,
                alarmHour = 7,
                alarmMinute = 0,
                escrowTxSignature = "devnet-alarm-trigger",
                createdAtIso = Instant.now().toString()
            )
        openCameraProof(found, triggerLoudAlarm = true)
    }

    fun openCameraProof(commitment: LocalStakeCommitment, triggerLoudAlarm: Boolean) {
        if (triggerLoudAlarm) {
            AlarmToneController.start(appContext)
        }
        _uiState.update {
            it.copy(
                activeProof = ProofChallengeState(
                    commitment = commitment,
                    fromAlarm = triggerLoudAlarm,
                    loadingPrompt = true
                )
            )
        }
        requestFreshChallengePrompt(commitment)
    }

    fun requestFreshChallengePrompt(commitment: LocalStakeCommitment) {
        viewModelScope.launch {
            _uiState.update { state ->
                state.copy(
                    activeProof = state.activeProof?.copy(
                        loadingPrompt = true,
                        error = null,
                        result = null
                    )
                )
            }
            val prompt = runCatching {
                api.requestAiChallenge(commitment.title, commitment.environmentHint)
            }.getOrElse {
                AiChallengePrompt(
                    targetPrompt = "Hold a mug, toothbrush, or notebook in clear light away from bed",
                    hint = commitment.environmentHint
                )
            }
            _uiState.update { state ->
                state.copy(
                    activeProof = state.activeProof?.copy(
                        loadingPrompt = false,
                        prompt = prompt
                    )
                )
            }
        }
    }

    fun submitCapturedLiveFrame(jpegBase64: String) {
        val session = _uiState.value.wallet ?: return
        val proof = _uiState.value.activeProof ?: return
        val targetPrompt = proof.prompt?.targetPrompt ?: "Show a mug or notebook in clear light"

        viewModelScope.launch {
            _uiState.update { state ->
                state.copy(
                    activeProof = state.activeProof?.copy(verifying = true, error = null)
                )
            }
            runCatching {
                api.verifyLiveCameraProof(
                    imageBase64Jpeg = jpegBase64,
                    targetPrompt = targetPrompt,
                    habitTitle = proof.commitment.title,
                    walletPubkey = session.publicKey,
                    poolId = proof.commitment.id,
                    dayIndex = proof.commitment.completedDays + 1
                )
            }.onSuccess { result ->
                if (result.verified) {
                    AlarmToneController.stop()
                }
                _uiState.update { state ->
                    state.copy(
                        activeProof = state.activeProof?.copy(
                            verifying = false,
                            result = result,
                            error = if (result.verified) null else result.reason
                        )
                    )
                }
            }.onFailure { err ->
                _uiState.update { state ->
                    state.copy(
                        activeProof = state.activeProof?.copy(
                            verifying = false,
                            error = err.message ?: "Live photo verification failed. Retake in brighter light."
                        )
                    )
                }
            }
        }
    }

    fun signAndBroadcastCheckinReceipt(sender: ActivityResultSender) {
        val session = _uiState.value.wallet ?: return
        val proof = _uiState.value.activeProof ?: return
        val verifiedResult = proof.result ?: return
        if (!verifiedResult.verified) return

        viewModelScope.launch {
            _uiState.update { state ->
                state.copy(activeProof = state.activeProof?.copy(broadcasting = true, error = null))
            }
            runCatching {
                val blockhash = api.fetchLatestBlockhash()
                val memo = "ACTAKE|CHECKIN|${proof.commitment.id}|DAY${proof.commitment.completedDays + 1}|${verifiedResult.proofHash.take(16)}"
                val unsignedTx = SolanaLegacyTxBuilder.buildMemoTransaction(
                    feePayerPubkey = session.publicKey,
                    recentBlockhash = blockhash,
                    memoText = memo
                )
                val (signedBase64, updatedToken) = mwa
                    .signTransactionBytes(sender, unsignedTx, session.authToken)
                    .getOrThrow()

                if (!updatedToken.isNullOrBlank() && updatedToken != session.authToken) {
                    val refreshed = session.copy(authToken = updatedToken)
                    store.saveWalletSession(refreshed)
                    _uiState.update { it.copy(wallet = refreshed) }
                }

                val txSignature = api.broadcastSignedTransaction(signedBase64)
                val updatedCommitments = _uiState.value.commitments.map { item ->
                    if (item.id == proof.commitment.id) {
                        item.copy(
                            completedDays = (item.completedDays + 1).coerceAtMost(item.totalDays),
                            lastCheckinTxSignature = txSignature
                        )
                    } else {
                        item
                    }
                }
                store.saveCommitments(session.publicKey, updatedCommitments)
                _uiState.update { state ->
                    state.copy(
                        commitments = updatedCommitments,
                        activeProof = state.activeProof?.copy(
                            broadcasting = false,
                            confirmedTxSignature = txSignature
                        )
                    )
                }
                showBanner("On-chain check-in confirmed on Solana Devnet")
            }.onFailure { err ->
                _uiState.update { state ->
                    state.copy(
                        activeProof = state.activeProof?.copy(
                            broadcasting = false,
                            error = err.message ?: "Could not sign Devnet check-in receipt."
                        )
                    )
                }
            }
        }
    }

    fun closeCameraProof() {
        AlarmToneController.stop()
        _uiState.update { it.copy(activeProof = null) }
    }

    fun refreshHunts() {
        viewModelScope.launch {
            _uiState.update { it.copy(loadingHunts = true) }
            runCatching { api.fetchPublicGeoHunts() }
                .onSuccess { hunts ->
                    _uiState.update { state ->
                        val nextSelected = state.selectedHuntId?.takeIf { id ->
                            hunts.any { it.id == id }
                        } ?: hunts.firstOrNull()?.id
                        state.copy(
                            hunts = hunts,
                            selectedHuntId = nextSelected,
                            loadingHunts = false
                        )
                    }
                }
                .onFailure { err ->
                    _uiState.update { it.copy(loadingHunts = false) }
                    showBanner(err.message ?: "Unable to load GeoDrops hunts.", isError = true)
                }
        }
    }

    fun selectHunt(huntId: String) {
        _uiState.update { it.copy(selectedHuntId = huntId, lastGeoClaimSignature = null) }
        val wallet = _uiState.value.wallet
        if (wallet != null) {
            viewModelScope.launch { api.joinGeoHunt(huntId, wallet.publicKey) }
        }
        recomputeNavigationForCurrentCoords()
    }

    fun startLiveSensors() {
        _uiState.update { state ->
            state.copy(
                navSnapshot = state.navSnapshot.copy(
                    sensorsActive = true,
                    indoorDemoMode = false
                )
            )
        }
        sensorManager.start(
            onLocation = { lat, lng, accuracy ->
                updateNavigationCoords(lat, lng, accuracy, indoorDemo = false)
            },
            onHeading = { heading ->
                _uiState.update { state ->
                    state.copy(navSnapshot = state.navSnapshot.copy(compassHeadingDeg = heading))
                }
            }
        )
    }

    fun stopSensors() {
        sensorManager.stop()
        _uiState.update { state ->
            state.copy(
                navSnapshot = state.navSnapshot.copy(sensorsActive = false, indoorDemoMode = false),
                arOverlayOpen = false
            )
        }
    }

    fun enableIndoorDemoMode(distanceMetersFromTarget: Double = 8.0) {
        sensorManager.stop()
        val hunt = _uiState.value.selectedHunt ?: return
        val latOffset = distanceMetersFromTarget / 111_320.0
        val lngOffset = 0.0 / (111_320.0 * cos(Math.toRadians(hunt.targetLat)).coerceAtLeast(0.1))
        updateNavigationCoords(
            lat = hunt.targetLat + latOffset,
            lng = hunt.targetLng + lngOffset,
            accuracy = 4f,
            indoorDemo = true
        )
    }

    fun setIndoorDemoDistance(distanceMeters: Double) {
        val hunt = _uiState.value.selectedHunt ?: return
        val latOffset = distanceMeters / 111_320.0
        updateNavigationCoords(
            lat = hunt.targetLat + latOffset,
            lng = hunt.targetLng,
            accuracy = 4f,
            indoorDemo = true
        )
    }

    private fun updateNavigationCoords(
        lat: Double,
        lng: Double,
        accuracy: Float,
        indoorDemo: Boolean
    ) {
        val hunt = _uiState.value.selectedHunt
        val distance = hunt?.let {
            LocationCompassManager.haversineMeters(lat, lng, it.targetLat, it.targetLng)
        }
        val bearing = hunt?.let {
            LocationCompassManager.forwardBearingDeg(lat, lng, it.targetLat, it.targetLng)
        } ?: 0f
        val inside = if (hunt != null && distance != null) {
            if (hunt.geofencePolygon.size >= 3) {
                LocationCompassManager.isInsidePolygon(lat, lng, hunt.geofencePolygon) ||
                    distance <= hunt.radiusMeters
            } else {
                distance <= hunt.radiusMeters
            }
        } else {
            false
        }

        _uiState.update { state ->
            state.copy(
                navSnapshot = state.navSnapshot.copy(
                    sensorsActive = !indoorDemo,
                    indoorDemoMode = indoorDemo,
                    currentLat = lat,
                    currentLng = lng,
                    accuracyMeters = accuracy,
                    distanceToTargetMeters = distance,
                    bearingToTargetDeg = bearing,
                    insideGeofence = inside
                )
            )
        }
    }

    private fun recomputeNavigationForCurrentCoords() {
        val nav = _uiState.value.navSnapshot
        val lat = nav.currentLat ?: return
        val lng = nav.currentLng ?: return
        updateNavigationCoords(lat, lng, nav.accuracyMeters, nav.indoorDemoMode)
    }

    fun setArOverlayOpen(open: Boolean) {
        _uiState.update { it.copy(arOverlayOpen = open) }
    }

    fun claimSelectedGeoDrop(sender: ActivityResultSender) {
        val session = _uiState.value.wallet ?: return
        val hunt = _uiState.value.selectedHunt ?: return
        val nav = _uiState.value.navSnapshot
        val lat = nav.currentLat ?: hunt.targetLat
        val lng = nav.currentLng ?: hunt.targetLng

        viewModelScope.launch {
            _uiState.update { it.copy(claimingGeoDrop = true) }
            runCatching {
                val verify = api.verifyGeoDropClaim(
                    huntId = hunt.id,
                    hunterPubkey = session.publicKey,
                    lat = lat,
                    lng = lng,
                    accuracyMeters = nav.accuracyMeters.coerceAtMost(15f),
                    simulated = nav.indoorDemoMode
                )
                if (!verify.verified) {
                    throw IllegalStateException(verify.error ?: verify.message ?: "Move closer inside the geofence to unlock.")
                }

                val signedBase64Pair = if (!verify.serializedTransactionBase64.isNullOrBlank()) {
                    mwa.signBase64Transaction(sender, verify.serializedTransactionBase64, session.authToken)
                        .getOrThrow()
                } else {
                    val blockhash = api.fetchLatestBlockhash()
                    val memo = "ACTAKE|GEODROP|${hunt.id}|${verify.oracleSignature.take(16)}"
                    val fallbackTx = SolanaLegacyTxBuilder.buildMemoTransaction(
                        feePayerPubkey = session.publicKey,
                        recentBlockhash = blockhash,
                        memoText = memo
                    )
                    mwa.signTransactionBytes(sender, fallbackTx, session.authToken).getOrThrow()
                }

                val (signedBase64, updatedToken) = signedBase64Pair
                if (!updatedToken.isNullOrBlank() && updatedToken != session.authToken) {
                    val refreshed = session.copy(authToken = updatedToken)
                    store.saveWalletSession(refreshed)
                    _uiState.update { it.copy(wallet = refreshed) }
                }

                val txSignature = api.broadcastSignedTransaction(signedBase64)
                val confirm = api.confirmGeoDropClaim(
                    huntId = hunt.id,
                    hunterPubkey = session.publicKey,
                    txSignature = txSignature,
                    oracleSignature = verify.oracleSignature
                )

                _uiState.update { state ->
                    val updatedHunts = if (confirm.hunt != null) {
                        state.hunts.map { if (it.id == hunt.id) confirm.hunt else it }
                    } else {
                        state.hunts
                    }
                    state.copy(
                        hunts = updatedHunts,
                        claimingGeoDrop = false,
                        arOverlayOpen = false,
                        lastGeoClaimSignature = txSignature
                    )
                }
                showBanner("GeoDrop unlocked! ${hunt.rewardPerChest} ${hunt.tokenSymbol} claimed on Devnet")
                syncDevnet()
            }.onFailure { err ->
                _uiState.update { it.copy(claimingGeoDrop = false) }
                showBanner(err.message ?: "GeoDrop claim failed.", isError = true)
            }
        }
    }

    override fun onCleared() {
        super.onCleared()
        sensorManager.stop()
        AlarmToneController.stop()
    }
}
