package app.actake.mobile

import android.content.Intent
import android.os.Bundle
import androidx.activity.ComponentActivity
import androidx.activity.compose.setContent
import androidx.activity.enableEdgeToEdge
import androidx.activity.viewModels
import androidx.compose.foundation.background
import androidx.compose.foundation.layout.Arrangement
import androidx.compose.foundation.layout.Box
import androidx.compose.foundation.layout.Column
import androidx.compose.foundation.layout.Row
import androidx.compose.foundation.layout.fillMaxSize
import androidx.compose.foundation.layout.fillMaxWidth
import androidx.compose.foundation.layout.height
import androidx.compose.foundation.layout.padding
import androidx.compose.foundation.shape.RoundedCornerShape
import androidx.compose.material.icons.Icons
import androidx.compose.material.icons.rounded.AccountBalanceWallet
import androidx.compose.material.icons.rounded.Close
import androidx.compose.material.icons.rounded.Map
import androidx.compose.material.icons.rounded.Settings
import androidx.compose.material3.ExperimentalMaterial3Api
import androidx.compose.material3.Icon
import androidx.compose.material3.IconButton
import androidx.compose.material3.MaterialTheme
import androidx.compose.material3.NavigationBar
import androidx.compose.material3.NavigationBarItem
import androidx.compose.material3.NavigationBarItemDefaults
import androidx.compose.material3.Scaffold
import androidx.compose.material3.Surface
import androidx.compose.material3.Text
import androidx.compose.material3.TopAppBar
import androidx.compose.material3.TopAppBarDefaults
import androidx.compose.runtime.Composable
import androidx.compose.runtime.getValue
import androidx.compose.ui.Alignment
import androidx.compose.ui.Modifier
import androidx.compose.ui.graphics.Color
import androidx.compose.ui.unit.dp
import androidx.lifecycle.compose.collectAsStateWithLifecycle
import app.actake.mobile.alarm.HabitAlarmScheduler
import app.actake.mobile.theme.ActakeColors
import app.actake.mobile.theme.ActakeTheme
import app.actake.mobile.ui.CameraProofScreen
import app.actake.mobile.ui.HuntsScreen
import app.actake.mobile.ui.OnboardingScreen
import app.actake.mobile.ui.SettingsScreen
import app.actake.mobile.ui.VaultScreen
import app.actake.mobile.viewmodel.ActakeViewModel
import app.actake.mobile.viewmodel.AppTab
import com.solana.mobilewalletadapter.clientlib.ActivityResultSender

class MainActivity : ComponentActivity() {
    private val viewModel: ActakeViewModel by viewModels()
    private lateinit var activityResultSender: ActivityResultSender

    override fun onCreate(savedInstanceState: Bundle?) {
        super.onCreate(savedInstanceState)
        enableEdgeToEdge()

        // MWA 2.0 requires ActivityResultSender to be registered before STARTED
        activityResultSender = ActivityResultSender(this)
        handleIncomingAlarmIntent(intent)

        setContent {
            ActakeTheme {
                ActakeRootHost(
                    viewModel = viewModel,
                    activityResultSender = activityResultSender
                )
            }
        }
    }

    override fun onNewIntent(intent: Intent) {
        super.onNewIntent(intent)
        handleIncomingAlarmIntent(intent)
    }

    private fun handleIncomingAlarmIntent(intent: Intent?) {
        val alarmPoolId = intent?.getStringExtra(HabitAlarmScheduler.EXTRA_POOL_ID)
        if (!alarmPoolId.isNullOrBlank()) {
            viewModel.launchAlarmProofForPoolId(alarmPoolId)
        }
    }
}

@OptIn(ExperimentalMaterial3Api::class)
@Composable
private fun ActakeRootHost(
    viewModel: ActakeViewModel,
    activityResultSender: ActivityResultSender
) {
    val state by viewModel.uiState.collectAsStateWithLifecycle()

    val wallet = state.wallet
    if (wallet == null) {
        OnboardingScreen(
            connecting = state.connectingWallet,
            errorBanner = if (state.bannerIsError) state.bannerMessage else null,
            onConnectMwa = { viewModel.connectWallet(activityResultSender) }
        )
        return
    }

    val activeProof = state.activeProof
    if (activeProof != null) {
        CameraProofScreen(
            proof = activeProof,
            onRefreshPrompt = { viewModel.requestFreshChallengePrompt(activeProof.commitment) },
            onCapturedFrameBase64 = { viewModel.submitCapturedLiveFrame(it) },
            onSignOnChainReceipt = { viewModel.signAndBroadcastCheckinReceipt(activityResultSender) },
            onClose = { viewModel.closeCameraProof() }
        )
        return
    }

    Scaffold(
        containerColor = ActakeColors.Canvas,
        topBar = {
            if (!state.arOverlayOpen) {
                TopAppBar(
                    title = {
                        Text(
                            text = when (state.activeTab) {
                                AppTab.VAULT -> "Actake Vault"
                                AppTab.HUNTS -> "GeoDrops AR"
                                AppTab.SETTINGS -> "Diagnostics"
                            },
                            style = MaterialTheme.typography.titleLarge,
                            color = ActakeColors.InkPrimary
                        )
                    },
                    colors = TopAppBarDefaults.topAppBarColors(
                        containerColor = ActakeColors.Surface
                    )
                )
            }
        },
        bottomBar = {
            if (!state.arOverlayOpen) {
                NavigationBar(
                    containerColor = ActakeColors.Surface,
                    tonalElevation = 0.dp,
                    modifier = Modifier.height(68.dp)
                ) {
                    NavigationBarItem(
                        selected = state.activeTab == AppTab.VAULT,
                        onClick = { viewModel.selectTab(AppTab.VAULT) },
                        icon = { Icon(Icons.Rounded.AccountBalanceWallet, contentDescription = "Vault") },
                        label = { Text("Vault") },
                        colors = NavigationBarItemDefaults.colors(
                            selectedIconColor = ActakeColors.AccentOrange,
                            selectedTextColor = ActakeColors.AccentOrange,
                            indicatorColor = ActakeColors.AccentOrangeSoft
                        )
                    )
                    NavigationBarItem(
                        selected = state.activeTab == AppTab.HUNTS,
                        onClick = { viewModel.selectTab(AppTab.HUNTS) },
                        icon = { Icon(Icons.Rounded.Map, contentDescription = "Hunts") },
                        label = { Text("Hunts") },
                        colors = NavigationBarItemDefaults.colors(
                            selectedIconColor = ActakeColors.AccentOrange,
                            selectedTextColor = ActakeColors.AccentOrange,
                            indicatorColor = ActakeColors.AccentOrangeSoft
                        )
                    )
                    NavigationBarItem(
                        selected = state.activeTab == AppTab.SETTINGS,
                        onClick = { viewModel.selectTab(AppTab.SETTINGS) },
                        icon = { Icon(Icons.Rounded.Settings, contentDescription = "Settings") },
                        label = { Text("Settings") },
                        colors = NavigationBarItemDefaults.colors(
                            selectedIconColor = ActakeColors.AccentOrange,
                            selectedTextColor = ActakeColors.AccentOrange,
                            indicatorColor = ActakeColors.AccentOrangeSoft
                        )
                    )
                }
            }
        }
    ) { innerPadding ->
        Box(
            modifier = Modifier
                .fillMaxSize()
                .padding(innerPadding)
                .background(ActakeColors.Canvas)
        ) {
            Column(modifier = Modifier.fillMaxSize()) {
                if (!state.bannerMessage.isNullOrBlank()) {
                    Surface(
                        shape = RoundedCornerShape(14.dp),
                        color = if (state.bannerIsError) ActakeColors.DangerSoft else ActakeColors.SuccessSoft,
                        modifier = Modifier
                            .fillMaxWidth()
                            .padding(horizontal = 16.dp, vertical = 8.dp)
                    ) {
                        Row(
                            modifier = Modifier.padding(horizontal = 14.dp, vertical = 10.dp),
                            horizontalArrangement = Arrangement.SpaceBetween,
                            verticalAlignment = Alignment.CenterVertically
                        ) {
                            Text(
                                text = state.bannerMessage.orEmpty(),
                                style = MaterialTheme.typography.bodyMedium,
                                color = if (state.bannerIsError) ActakeColors.DangerRed else ActakeColors.SuccessGreen,
                                modifier = Modifier.weight(1f)
                            )
                            IconButton(onClick = { viewModel.clearBanner() }) {
                                Icon(
                                    Icons.Rounded.Close,
                                    contentDescription = "Dismiss",
                                    tint = if (state.bannerIsError) ActakeColors.DangerRed else ActakeColors.SuccessGreen
                                )
                            }
                        }
                    }
                }

                Box(modifier = Modifier.weight(1f)) {
                    when (state.activeTab) {
                        AppTab.VAULT -> VaultScreen(
                            wallet = wallet,
                            telemetry = state.telemetry,
                            syncing = state.syncingDevnet,
                            commitments = state.commitments,
                            creatingStake = state.creatingStake,
                            onSyncDevnet = { viewModel.syncDevnet() },
                            onCreateStake = { title, cat, hint, token, amt, days, hr, min ->
                                viewModel.createHabitStake(
                                    sender = activityResultSender,
                                    title = title,
                                    categoryId = cat,
                                    environmentHint = hint,
                                    tokenSymbol = token,
                                    stakeAmount = amt,
                                    totalDays = days,
                                    alarmHour = hr,
                                    alarmMinute = min
                                )
                            },
                            onVerifyNow = { viewModel.openCameraProof(it, triggerLoudAlarm = false) },
                            onTestAlarm = { viewModel.openCameraProof(it, triggerLoudAlarm = true) }
                        )

                        AppTab.HUNTS -> HuntsScreen(
                            hunts = state.hunts,
                            selectedHunt = state.selectedHunt,
                            loading = state.loadingHunts,
                            nav = state.navSnapshot,
                            arOverlayOpen = state.arOverlayOpen,
                            claiming = state.claimingGeoDrop,
                            lastClaimSignature = state.lastGeoClaimSignature,
                            onSelectHunt = { viewModel.selectHunt(it) },
                            onStartLiveSensors = { viewModel.startLiveSensors() },
                            onEnableIndoorDemo = { viewModel.enableIndoorDemoMode() },
                            onSetIndoorDemoDistance = { viewModel.setIndoorDemoDistance(it) },
                            onOpenArOverlay = { viewModel.setArOverlayOpen(it) },
                            onClaimGeoDrop = { viewModel.claimSelectedGeoDrop(activityResultSender) }
                        )

                        AppTab.SETTINGS -> SettingsScreen(
                            wallet = wallet,
                            readiness = state.readiness,
                            loadingReadiness = state.loadingReadiness,
                            onRefreshReadiness = { viewModel.refreshReadiness() },
                            onDisconnect = { viewModel.disconnectWallet(activityResultSender) }
                        )
                    }
                }
            }
        }
    }
}
