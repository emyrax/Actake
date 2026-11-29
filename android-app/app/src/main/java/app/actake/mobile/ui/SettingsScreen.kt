package app.actake.mobile.ui

import android.content.Intent
import android.net.Uri
import androidx.compose.foundation.BorderStroke
import androidx.compose.foundation.background
import androidx.compose.foundation.layout.Arrangement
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
import androidx.compose.foundation.shape.RoundedCornerShape
import androidx.compose.material.icons.Icons
import androidx.compose.material.icons.rounded.Logout
import androidx.compose.material.icons.rounded.OpenInNew
import androidx.compose.material.icons.rounded.Refresh
import androidx.compose.material3.Button
import androidx.compose.material3.ButtonDefaults
import androidx.compose.material3.HorizontalDivider
import androidx.compose.material3.Icon
import androidx.compose.material3.IconButton
import androidx.compose.material3.MaterialTheme
import androidx.compose.material3.OutlinedButton
import androidx.compose.material3.Surface
import androidx.compose.material3.Text
import androidx.compose.runtime.Composable
import androidx.compose.ui.Alignment
import androidx.compose.ui.Modifier
import androidx.compose.ui.graphics.Color
import androidx.compose.ui.platform.LocalContext
import androidx.compose.ui.unit.dp
import app.actake.mobile.BuildConfig
import app.actake.mobile.data.SystemReadinessDto
import app.actake.mobile.data.WalletSession
import app.actake.mobile.theme.ActakeColors

@Composable
fun SettingsScreen(
    wallet: WalletSession,
    readiness: SystemReadinessDto?,
    loadingReadiness: Boolean,
    onRefreshReadiness: () -> Unit,
    onDisconnect: () -> Unit
) {
    val context = LocalContext.current
    val programId = readiness?.escrowProgramId?.takeIf { it.isNotBlank() }
        ?: BuildConfig.ESCROW_PROGRAM_ID

    LazyColumn(
        modifier = Modifier
            .fillMaxSize()
            .background(ActakeColors.Canvas),
        contentPadding = PaddingValues(18.dp),
        verticalArrangement = Arrangement.spacedBy(16.dp)
    ) {
        item {
            Surface(
                shape = RoundedCornerShape(20.dp),
                color = ActakeColors.Surface,
                border = BorderStroke(1.dp, ActakeColors.Border)
            ) {
                Column(
                    modifier = Modifier
                        .fillMaxWidth()
                        .padding(18.dp),
                    verticalArrangement = Arrangement.spacedBy(10.dp)
                ) {
                    Text(
                        text = "Connected Mobile Wallet",
                        style = MaterialTheme.typography.titleMedium,
                        color = ActakeColors.InkPrimary
                    )
                    Text(
                        text = wallet.walletLabel,
                        style = MaterialTheme.typography.bodyMedium,
                        color = ActakeColors.InkSecondary
                    )
                    Text(
                        text = wallet.publicKey,
                        style = MaterialTheme.typography.labelSmall,
                        color = ActakeColors.InkPrimary
                    )
                    OutlinedButton(
                        onClick = {
                            val url = "https://solscan.io/account/${wallet.publicKey}?cluster=devnet"
                            context.startActivity(Intent(Intent.ACTION_VIEW, Uri.parse(url)))
                        },
                        modifier = Modifier
                            .fillMaxWidth()
                            .height(46.dp),
                        shape = RoundedCornerShape(12.dp)
                    ) {
                        Icon(Icons.Rounded.OpenInNew, contentDescription = null, modifier = Modifier.size(16.dp))
                        Spacer(modifier = Modifier.size(6.dp))
                        Text("Inspect Wallet on Solscan Devnet")
                    }
                }
            }
        }

        item {
            Surface(
                shape = RoundedCornerShape(20.dp),
                color = ActakeColors.Surface,
                border = BorderStroke(1.dp, ActakeColors.Border)
            ) {
                Column(
                    modifier = Modifier
                        .fillMaxWidth()
                        .padding(18.dp),
                    verticalArrangement = Arrangement.spacedBy(10.dp)
                ) {
                    Row(
                        modifier = Modifier.fillMaxWidth(),
                        horizontalArrangement = Arrangement.SpaceBetween,
                        verticalAlignment = Alignment.CenterVertically
                    ) {
                        Text(
                            text = "Devnet & Protocol Diagnostics",
                            style = MaterialTheme.typography.titleMedium,
                            color = ActakeColors.InkPrimary
                        )
                        IconButton(onClick = onRefreshReadiness, enabled = !loadingReadiness) {
                            Icon(Icons.Rounded.Refresh, contentDescription = "Refresh Diagnostics")
                        }
                    }

                    DiagnosticRow("API Origin", BuildConfig.API_BASE_URL)
                    DiagnosticRow("Solana Cluster", readiness?.solanaCluster ?: BuildConfig.SOLANA_CLUSTER)
                    DiagnosticRow(
                        "Live Slot",
                        readiness?.solanaLiveSlot?.toString() ?: if (loadingReadiness) "Checking…" else "Synced"
                    )
                    DiagnosticRow("Escrow Program", programId)
                    readiness?.escrowWallet?.takeIf { it.isNotBlank() }?.let {
                        DiagnosticRow("Escrow Vault", it)
                    }
                    DiagnosticRow(
                        "Gemini Vision Oracle",
                        if (readiness?.geminiConfigured == true) "Configured" else "Fallback Active"
                    )

                    HorizontalDivider(color = ActakeColors.Border)

                    OutlinedButton(
                        onClick = {
                            val url = "https://solscan.io/account/$programId?cluster=devnet"
                            context.startActivity(Intent(Intent.ACTION_VIEW, Uri.parse(url)))
                        },
                        modifier = Modifier
                            .fillMaxWidth()
                            .height(46.dp),
                        shape = RoundedCornerShape(12.dp)
                    ) {
                        Icon(Icons.Rounded.OpenInNew, contentDescription = null, modifier = Modifier.size(16.dp))
                        Spacer(modifier = Modifier.size(6.dp))
                        Text("Inspect Escrow Program on Solscan")
                    }
                }
            }
        }

        item {
            Button(
                onClick = onDisconnect,
                modifier = Modifier
                    .fillMaxWidth()
                    .height(52.dp),
                shape = RoundedCornerShape(14.dp),
                colors = ButtonDefaults.buttonColors(
                    containerColor = ActakeColors.DangerSoft,
                    contentColor = ActakeColors.DangerRed
                )
            ) {
                Icon(Icons.Rounded.Logout, contentDescription = null, modifier = Modifier.size(18.dp))
                Spacer(modifier = Modifier.size(8.dp))
                Text("Disconnect Mobile Wallet", style = MaterialTheme.typography.labelLarge)
            }
        }
    }
}

@Composable
private fun DiagnosticRow(label: String, value: String) {
    Column(verticalArrangement = Arrangement.spacedBy(2.dp)) {
        Text(
            text = label,
            style = MaterialTheme.typography.bodyMedium,
            color = ActakeColors.InkSecondary
        )
        Text(
            text = value,
            style = MaterialTheme.typography.labelSmall,
            color = ActakeColors.InkPrimary
        )
    }
}
