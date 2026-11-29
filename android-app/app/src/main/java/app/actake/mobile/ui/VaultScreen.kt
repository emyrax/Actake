package app.actake.mobile.ui

import androidx.compose.foundation.BorderStroke
import androidx.compose.foundation.background
import androidx.compose.foundation.layout.Arrangement
import androidx.compose.foundation.layout.Box
import androidx.compose.foundation.layout.Column
import androidx.compose.foundation.layout.PaddingValues
import androidx.compose.foundation.layout.Row
import androidx.compose.foundation.layout.Spacer
import androidx.compose.foundation.layout.fillMaxSize
import androidx.compose.foundation.layout.fillMaxWidth
import androidx.compose.foundation.layout.height
import androidx.compose.foundation.layout.padding
import androidx.compose.foundation.layout.size
import androidx.compose.foundation.lazy.LazyColumn
import androidx.compose.foundation.lazy.items
import androidx.compose.foundation.shape.RoundedCornerShape
import androidx.compose.material.icons.Icons
import androidx.compose.material.icons.rounded.Add
import androidx.compose.material.icons.rounded.Alarm
import androidx.compose.material.icons.rounded.CameraAlt
import androidx.compose.material.icons.rounded.NotificationsActive
import androidx.compose.material.icons.rounded.Refresh
import androidx.compose.material3.Button
import androidx.compose.material3.ButtonDefaults
import androidx.compose.material3.CircularProgressIndicator
import androidx.compose.material3.ExperimentalMaterial3Api
import androidx.compose.material3.HorizontalDivider
import androidx.compose.material3.Icon
import androidx.compose.material3.IconButton
import androidx.compose.material3.MaterialTheme
import androidx.compose.material3.ModalBottomSheet
import androidx.compose.material3.OutlinedButton
import androidx.compose.material3.OutlinedTextField
import androidx.compose.material3.Surface
import androidx.compose.material3.Text
import androidx.compose.material3.rememberModalBottomSheetState
import androidx.compose.runtime.Composable
import androidx.compose.runtime.getValue
import androidx.compose.runtime.mutableIntStateOf
import androidx.compose.runtime.mutableStateOf
import androidx.compose.runtime.remember
import androidx.compose.runtime.setValue
import androidx.compose.ui.Alignment
import androidx.compose.ui.Modifier
import androidx.compose.ui.graphics.Color
import androidx.compose.ui.text.font.FontFamily
import androidx.compose.ui.text.font.FontWeight
import androidx.compose.ui.unit.dp
import androidx.compose.ui.unit.sp
import app.actake.mobile.data.DevnetTelemetry
import app.actake.mobile.data.LocalStakeCommitment
import app.actake.mobile.data.WalletSession
import app.actake.mobile.theme.ActakeColors
import java.util.Locale

@OptIn(ExperimentalMaterial3Api::class)
@Composable
fun VaultScreen(
    wallet: WalletSession,
    telemetry: DevnetTelemetry,
    syncing: Boolean,
    commitments: List<LocalStakeCommitment>,
    creatingStake: Boolean,
    onSyncDevnet: () -> Unit,
    onCreateStake: (
        title: String,
        categoryId: String,
        environmentHint: String,
        tokenSymbol: String,
        stakeAmount: Double,
        totalDays: Int,
        alarmHour: Int,
        alarmMinute: Int
    ) -> Unit,
    onVerifyNow: (LocalStakeCommitment) -> Unit,
    onTestAlarm: (LocalStakeCommitment) -> Unit
) {
    var showCreateSheet by remember { mutableStateOf(false) }

    Box(
        modifier = Modifier
            .fillMaxSize()
            .background(ActakeColors.Canvas)
    ) {
        LazyColumn(
            modifier = Modifier.fillMaxSize(),
            contentPadding = PaddingValues(start = 18.dp, end = 18.dp, top = 14.dp, bottom = 96.dp),
            verticalArrangement = Arrangement.spacedBy(16.dp)
        ) {
            item {
                VaultBalanceCard(
                    wallet = wallet,
                    telemetry = telemetry,
                    syncing = syncing,
                    onSyncDevnet = onSyncDevnet
                )
            }

            item {
                Row(
                    modifier = Modifier.fillMaxWidth(),
                    horizontalArrangement = Arrangement.SpaceBetween,
                    verticalAlignment = Alignment.CenterVertically
                ) {
                    Column {
                        Text(
                            text = "Active Commitments",
                            style = MaterialTheme.typography.titleLarge,
                            color = ActakeColors.InkPrimary
                        )
                        Text(
                            text = "${commitments.size} scheduled · Live CameraX proof",
                            style = MaterialTheme.typography.bodyMedium,
                            color = ActakeColors.InkSecondary
                        )
                    }
                    Button(
                        onClick = { showCreateSheet = true },
                        shape = RoundedCornerShape(14.dp),
                        colors = ButtonDefaults.buttonColors(
                            containerColor = ActakeColors.AccentOrange,
                            contentColor = Color.White
                        ),
                        contentPadding = PaddingValues(horizontal = 16.dp, vertical = 12.dp)
                    ) {
                        Icon(Icons.Rounded.Add, contentDescription = null, modifier = Modifier.size(18.dp))
                        Spacer(modifier = Modifier.size(6.dp))
                        Text("New Stake", style = MaterialTheme.typography.labelLarge)
                    }
                }
            }

            if (commitments.isEmpty()) {
                item {
                    Surface(
                        shape = RoundedCornerShape(20.dp),
                        color = ActakeColors.Surface,
                        border = BorderStroke(1.dp, ActakeColors.Border)
                    ) {
                        Column(
                            modifier = Modifier
                                .fillMaxWidth()
                                .padding(20.dp),
                            verticalArrangement = Arrangement.spacedBy(10.dp)
                        ) {
                            Text(
                                text = "No active habit stakes yet",
                                style = MaterialTheme.typography.titleMedium,
                                color = ActakeColors.InkPrimary
                            )
                            Text(
                                text = "Lock USDC or 0%-fee SKR on Solana Devnet and pair it with a loud native Android alarm. When the cutoff hits, capture live CameraX proof to protect your stake.",
                                style = MaterialTheme.typography.bodyMedium,
                                color = ActakeColors.InkSecondary
                            )
                            Button(
                                onClick = { showCreateSheet = true },
                                modifier = Modifier
                                    .fillMaxWidth()
                                    .height(48.dp),
                                shape = RoundedCornerShape(14.dp),
                                colors = ButtonDefaults.buttonColors(
                                    containerColor = ActakeColors.InkPrimary,
                                    contentColor = Color.White
                                )
                            ) {
                                Text("Create First Devnet Stake")
                            }
                        }
                    }
                }
            } else {
                items(commitments, key = { it.id }) { item ->
                    CommitmentCard(
                        commitment = item,
                        onVerifyNow = { onVerifyNow(item) },
                        onTestAlarm = { onTestAlarm(item) }
                    )
                }
            }
        }
    }

    if (showCreateSheet) {
        val sheetState = rememberModalBottomSheetState(skipPartiallyExpanded = true)
        ModalBottomSheet(
            onDismissRequest = { if (!creatingStake) showCreateSheet = false },
            sheetState = sheetState,
            containerColor = ActakeColors.Surface
        ) {
            CreateStakeSheetContent(
                creating = creatingStake,
                onSubmit = { title, category, hint, token, amount, days, hour, minute ->
                    onCreateStake(title, category, hint, token, amount, days, hour, minute)
                    showCreateSheet = false
                }
            )
        }
    }
}

@Composable
private fun VaultBalanceCard(
    wallet: WalletSession,
    telemetry: DevnetTelemetry,
    syncing: Boolean,
    onSyncDevnet: () -> Unit
) {
    val shortAddr = if (wallet.publicKey.length > 12) {
        "${wallet.publicKey.take(6)}…${wallet.publicKey.takeLast(4)}"
    } else {
        wallet.publicKey
    }

    Surface(
        shape = RoundedCornerShape(22.dp),
        color = ActakeColors.InkPrimary,
        modifier = Modifier.fillMaxWidth()
    ) {
        Column(
            modifier = Modifier.padding(20.dp),
            verticalArrangement = Arrangement.spacedBy(14.dp)
        ) {
            Row(
                modifier = Modifier.fillMaxWidth(),
                horizontalArrangement = Arrangement.SpaceBetween,
                verticalAlignment = Alignment.CenterVertically
            ) {
                Column {
                    Text(
                        text = wallet.walletLabel,
                        style = MaterialTheme.typography.bodyMedium,
                        color = Color.White.copy(alpha = 0.72f)
                    )
                    Text(
                        text = "$shortAddr · Devnet",
                        style = MaterialTheme.typography.labelSmall,
                        color = Color.White.copy(alpha = 0.9f)
                    )
                }
                IconButton(
                    onClick = onSyncDevnet,
                    enabled = !syncing
                ) {
                    if (syncing) {
                        CircularProgressIndicator(
                            modifier = Modifier.size(18.dp),
                            color = Color.White,
                            strokeWidth = 2.dp
                        )
                    } else {
                        Icon(
                            imageVector = Icons.Rounded.Refresh,
                            contentDescription = "Sync Devnet",
                            tint = Color.White
                        )
                    }
                }
            }

            Row(
                modifier = Modifier.fillMaxWidth(),
                horizontalArrangement = Arrangement.SpaceBetween
            ) {
                BalanceStat(
                    label = "SOL",
                    value = String.format(Locale.US, "%.4f", telemetry.solBalance)
                )
                BalanceStat(
                    label = "USDC",
                    value = String.format(Locale.US, "$%.2f", telemetry.usdcBalance)
                )
                BalanceStat(
                    label = "SKR (0% fee)",
                    value = String.format(Locale.US, "%.2f", telemetry.skrBalance)
                )
            }

            HorizontalDivider(color = Color.White.copy(alpha = 0.12f))

            Row(
                modifier = Modifier.fillMaxWidth(),
                horizontalArrangement = Arrangement.SpaceBetween
            ) {
                Text(
                    text = if (telemetry.slot > 0L) "Slot ${telemetry.slot}" else "Tap refresh to sync slot",
                    style = MaterialTheme.typography.labelSmall,
                    color = Color.White.copy(alpha = 0.7f)
                )
                telemetry.solPriceUsd?.let { price ->
                    Text(
                        text = String.format(Locale.US, "SOL $%.2f", price),
                        style = MaterialTheme.typography.labelSmall,
                        color = ActakeColors.AccentOrange
                    )
                }
            }
        }
    }
}

@Composable
private fun BalanceStat(label: String, value: String) {
    Column(verticalArrangement = Arrangement.spacedBy(2.dp)) {
        Text(
            text = label,
            style = MaterialTheme.typography.bodyMedium,
            color = Color.White.copy(alpha = 0.65f)
        )
        Text(
            text = value,
            fontFamily = FontFamily.Monospace,
            fontWeight = FontWeight.Bold,
            fontSize = 18.sp,
            color = Color.White
        )
    }
}

@Composable
private fun CommitmentCard(
    commitment: LocalStakeCommitment,
    onVerifyNow: () -> Unit,
    onTestAlarm: () -> Unit
) {
    val timeText = String.format(Locale.US, "%02d:%02d", commitment.alarmHour, commitment.alarmMinute)
    Surface(
        shape = RoundedCornerShape(20.dp),
        color = ActakeColors.Surface,
        border = BorderStroke(1.dp, ActakeColors.Border)
    ) {
        Column(
            modifier = Modifier
                .fillMaxWidth()
                .padding(18.dp),
            verticalArrangement = Arrangement.spacedBy(12.dp)
        ) {
            Row(
                modifier = Modifier.fillMaxWidth(),
                horizontalArrangement = Arrangement.SpaceBetween,
                verticalAlignment = Alignment.Top
            ) {
                Column(modifier = Modifier.weight(1f)) {
                    Text(
                        text = commitment.title,
                        style = MaterialTheme.typography.titleMedium,
                        color = ActakeColors.InkPrimary
                    )
                    Text(
                        text = "${commitment.stakeAmount} ${commitment.tokenSymbol} · ${commitment.completedDays}/${commitment.totalDays} days · Alarm $timeText",
                        style = MaterialTheme.typography.bodyMedium,
                        color = ActakeColors.InkSecondary
                    )
                }
                Icon(
                    imageVector = Icons.Rounded.Alarm,
                    contentDescription = null,
                    tint = ActakeColors.AccentOrange,
                    modifier = Modifier.size(20.dp)
                )
            }

            if (!commitment.lastCheckinTxSignature.isNullOrBlank()) {
                Text(
                    text = "Last proof tx: ${commitment.lastCheckinTxSignature.take(16)}…",
                    style = MaterialTheme.typography.labelSmall,
                    color = ActakeColors.SuccessGreen
                )
            }

            Row(
                modifier = Modifier.fillMaxWidth(),
                horizontalArrangement = Arrangement.spacedBy(10.dp)
            ) {
                Button(
                    onClick = onVerifyNow,
                    modifier = Modifier
                        .weight(1f)
                        .height(48.dp),
                    shape = RoundedCornerShape(14.dp),
                    colors = ButtonDefaults.buttonColors(
                        containerColor = ActakeColors.InkPrimary,
                        contentColor = Color.White
                    )
                ) {
                    Icon(Icons.Rounded.CameraAlt, contentDescription = null, modifier = Modifier.size(18.dp))
                    Spacer(modifier = Modifier.size(6.dp))
                    Text("Verify Now", style = MaterialTheme.typography.labelLarge)
                }

                OutlinedButton(
                    onClick = onTestAlarm,
                    modifier = Modifier.height(48.dp),
                    shape = RoundedCornerShape(14.dp),
                    border = BorderStroke(1.dp, ActakeColors.Border)
                ) {
                    Icon(
                        Icons.Rounded.NotificationsActive,
                        contentDescription = null,
                        tint = ActakeColors.AccentOrange,
                        modifier = Modifier.size(18.dp)
                    )
                    Spacer(modifier = Modifier.size(6.dp))
                    Text("Test Alarm", color = ActakeColors.InkPrimary)
                }
            }
        }
    }
}

@Composable
private fun CreateStakeSheetContent(
    creating: Boolean,
    onSubmit: (
        title: String,
        categoryId: String,
        environmentHint: String,
        tokenSymbol: String,
        stakeAmount: Double,
        totalDays: Int,
        alarmHour: Int,
        alarmMinute: Int
    ) -> Unit
) {
    var title by remember { mutableStateOf("06:30 AM Wake & Hydrate") }
    var tokenSymbol by remember { mutableStateOf("USDC") }
    var amountText by remember { mutableStateOf("10") }
    var days by remember { mutableIntStateOf(7) }
    var alarmHour by remember { mutableIntStateOf(6) }
    var alarmMinute by remember { mutableIntStateOf(30) }

    Column(
        modifier = Modifier
            .fillMaxWidth()
            .padding(horizontal = 20.dp, vertical = 12.dp),
        verticalArrangement = Arrangement.spacedBy(14.dp)
    ) {
        Text(
            text = "New Habit Stake",
            style = MaterialTheme.typography.headlineMedium,
            color = ActakeColors.InkPrimary
        )

        OutlinedTextField(
            value = title,
            onValueChange = { title = it },
            label = { Text("Habit commitment") },
            singleLine = true,
            modifier = Modifier.fillMaxWidth()
        )

        Row(
            modifier = Modifier.fillMaxWidth(),
            horizontalArrangement = Arrangement.spacedBy(10.dp)
        ) {
            listOf("USDC", "SKR").forEach { symbol ->
                val selected = tokenSymbol == symbol
                Button(
                    onClick = { tokenSymbol = symbol },
                    modifier = Modifier
                        .weight(1f)
                        .height(46.dp),
                    shape = RoundedCornerShape(12.dp),
                    colors = ButtonDefaults.buttonColors(
                        containerColor = if (selected) ActakeColors.InkPrimary else ActakeColors.SurfaceMuted,
                        contentColor = if (selected) Color.White else ActakeColors.InkPrimary
                    )
                ) {
                    Text(if (symbol == "SKR") "SKR (0% Fee)" else "USDC")
                }
            }
        }

        Row(
            modifier = Modifier.fillMaxWidth(),
            horizontalArrangement = Arrangement.spacedBy(10.dp)
        ) {
            OutlinedTextField(
                value = amountText,
                onValueChange = { amountText = it.filter { ch -> ch.isDigit() || ch == '.' } },
                label = { Text("Stake ($tokenSymbol)") },
                singleLine = true,
                modifier = Modifier.weight(1f)
            )
            OutlinedTextField(
                value = days.toString(),
                onValueChange = { days = it.filter(Char::isDigit).toIntOrNull()?.coerceIn(1, 365) ?: 7 },
                label = { Text("Days") },
                singleLine = true,
                modifier = Modifier.weight(1f)
            )
        }

        Row(
            modifier = Modifier.fillMaxWidth(),
            horizontalArrangement = Arrangement.spacedBy(10.dp)
        ) {
            OutlinedTextField(
                value = String.format(Locale.US, "%02d", alarmHour),
                onValueChange = { alarmHour = it.filter(Char::isDigit).toIntOrNull()?.coerceIn(0, 23) ?: 6 },
                label = { Text("Alarm Hour (0-23)") },
                singleLine = true,
                modifier = Modifier.weight(1f)
            )
            OutlinedTextField(
                value = String.format(Locale.US, "%02d", alarmMinute),
                onValueChange = { alarmMinute = it.filter(Char::isDigit).toIntOrNull()?.coerceIn(0, 59) ?: 0 },
                label = { Text("Minute (0-59)") },
                singleLine = true,
                modifier = Modifier.weight(1f)
            )
        }

        Button(
            onClick = {
                onSubmit(
                    title,
                    "morning_wakeup",
                    "Bathroom sink, coffee mug, water bottle, or bright window away from bed",
                    tokenSymbol,
                    amountText.toDoubleOrNull() ?: 10.0,
                    days,
                    alarmHour,
                    alarmMinute
                )
            },
            enabled = !creating,
            modifier = Modifier
                .fillMaxWidth()
                .height(54.dp),
            shape = RoundedCornerShape(16.dp),
            colors = ButtonDefaults.buttonColors(
                containerColor = ActakeColors.AccentOrange,
                contentColor = Color.White
            )
        ) {
            if (creating) {
                CircularProgressIndicator(
                    modifier = Modifier.size(20.dp),
                    color = Color.White,
                    strokeWidth = 2.dp
                )
                Spacer(modifier = Modifier.size(8.dp))
                Text("Signing via MWA…")
            } else {
                Text("Lock Stake & Schedule Alarm", style = MaterialTheme.typography.labelLarge)
            }
        }

        Spacer(modifier = Modifier.height(16.dp))
    }
}
