package app.actake.mobile.ui

import androidx.compose.foundation.BorderStroke
import androidx.compose.foundation.background
import androidx.compose.foundation.layout.Arrangement
import androidx.compose.foundation.layout.Box
import androidx.compose.foundation.layout.Column
import androidx.compose.foundation.layout.Row
import androidx.compose.foundation.layout.Spacer
import androidx.compose.foundation.layout.fillMaxSize
import androidx.compose.foundation.layout.fillMaxWidth
import androidx.compose.foundation.layout.height
import androidx.compose.foundation.layout.navigationBarsPadding
import androidx.compose.foundation.layout.padding
import androidx.compose.foundation.layout.size
import androidx.compose.foundation.layout.statusBarsPadding
import androidx.compose.foundation.shape.CircleShape
import androidx.compose.foundation.shape.RoundedCornerShape
import androidx.compose.material.icons.Icons
import androidx.compose.material.icons.rounded.Alarm
import androidx.compose.material.icons.rounded.CameraAlt
import androidx.compose.material.icons.rounded.Check
import androidx.compose.material.icons.rounded.Explore
import androidx.compose.material.icons.rounded.Wallet
import androidx.compose.material3.Button
import androidx.compose.material3.ButtonDefaults
import androidx.compose.material3.CircularProgressIndicator
import androidx.compose.material3.Icon
import androidx.compose.material3.MaterialTheme
import androidx.compose.material3.Surface
import androidx.compose.material3.Text
import androidx.compose.runtime.Composable
import androidx.compose.ui.Alignment
import androidx.compose.ui.Modifier
import androidx.compose.ui.draw.clip
import androidx.compose.ui.graphics.Color
import androidx.compose.ui.graphics.vector.ImageVector
import androidx.compose.ui.text.font.FontWeight
import androidx.compose.ui.unit.dp
import app.actake.mobile.theme.ActakeColors

@Composable
fun OnboardingScreen(
    connecting: Boolean,
    errorBanner: String?,
    onConnectMwa: () -> Unit
) {
    Column(
        modifier = Modifier
            .fillMaxSize()
            .background(ActakeColors.Canvas)
            .statusBarsPadding()
            .navigationBarsPadding()
            .padding(horizontal = 24.dp, vertical = 20.dp),
        verticalArrangement = Arrangement.SpaceBetween
    ) {
        Column(verticalArrangement = Arrangement.spacedBy(20.dp)) {
            Row(
                verticalAlignment = Alignment.CenterVertically,
                horizontalArrangement = Arrangement.spacedBy(12.dp)
            ) {
                Box(
                    modifier = Modifier
                        .size(44.dp)
                        .clip(CircleShape)
                        .background(ActakeColors.AccentOrange),
                    contentAlignment = Alignment.Center
                ) {
                    Icon(
                        imageVector = Icons.Rounded.Check,
                        contentDescription = "Actake",
                        tint = Color.White,
                        modifier = Modifier.size(24.dp)
                    )
                }
                Column {
                    Text(
                        text = "Actake",
                        style = MaterialTheme.typography.titleLarge,
                        color = ActakeColors.InkPrimary
                    )
                    Text(
                        text = "Solana Mobile · Devnet",
                        style = MaterialTheme.typography.bodyMedium,
                        color = ActakeColors.InkSecondary
                    )
                }
            }

            Spacer(modifier = Modifier.height(6.dp))

            Text(
                text = "Put real skin in the game. Beat the alarm. Hunt AR GeoDrops.",
                style = MaterialTheme.typography.headlineLarge,
                color = ActakeColors.InkPrimary
            )

            Text(
                text = "Built natively for Android and Solana Seeker with Mobile Wallet Adapter 2.0, hardware CameraX verification, persistent alarms, and outdoor GPS hunts.",
                style = MaterialTheme.typography.bodyLarge,
                color = ActakeColors.InkSecondary
            )

            Surface(
                shape = RoundedCornerShape(20.dp),
                color = ActakeColors.Surface,
                border = BorderStroke(1.dp, ActakeColors.Border)
            ) {
                Column(
                    modifier = Modifier.padding(18.dp),
                    verticalArrangement = Arrangement.spacedBy(14.dp)
                ) {
                    FeatureLine(
                        icon = Icons.Rounded.Alarm,
                        title = "Stake USDC or fee-free SKR",
                        subtitle = "Lock commitments on Devnet behind native Android wake alarms."
                    )
                    FeatureLine(
                        icon = Icons.Rounded.CameraAlt,
                        title = "Anti-cheat live CameraX proof",
                        subtitle = "Randomized physical targets verified by Gemini Vision & Ed25519."
                    )
                    FeatureLine(
                        icon = Icons.Rounded.Explore,
                        title = "Outdoor GeoDrops AR hunts",
                        subtitle = "Native GPS geofences, compass lock-on, and one-tap MWA claims."
                    )
                }
            }

            if (!errorBanner.isNullOrBlank()) {
                Surface(
                    shape = RoundedCornerShape(14.dp),
                    color = ActakeColors.DangerSoft,
                    border = BorderStroke(1.dp, ActakeColors.DangerRed.copy(alpha = 0.25f))
                ) {
                    Text(
                        text = errorBanner,
                        style = MaterialTheme.typography.bodyMedium,
                        color = ActakeColors.DangerRed,
                        modifier = Modifier.padding(14.dp)
                    )
                }
            }
        }

        Column(verticalArrangement = Arrangement.spacedBy(10.dp)) {
            Button(
                onClick = onConnectMwa,
                enabled = !connecting,
                modifier = Modifier
                    .fillMaxWidth()
                    .height(56.dp),
                shape = RoundedCornerShape(16.dp),
                colors = ButtonDefaults.buttonColors(
                    containerColor = ActakeColors.InkPrimary,
                    contentColor = Color.White
                )
            ) {
                if (connecting) {
                    CircularProgressIndicator(
                        modifier = Modifier.size(20.dp),
                        color = Color.White,
                        strokeWidth = 2.dp
                    )
                    Spacer(modifier = Modifier.size(10.dp))
                    Text("Authorizing Wallet…", style = MaterialTheme.typography.labelLarge)
                } else {
                    Icon(
                        imageVector = Icons.Rounded.Wallet,
                        contentDescription = null,
                        modifier = Modifier.size(20.dp)
                    )
                    Spacer(modifier = Modifier.size(10.dp))
                    Text("Connect Mobile Wallet (MWA)", style = MaterialTheme.typography.labelLarge)
                }
            }
            Text(
                text = "Supports Solana Seeker Seed Vault, Solflare, Phantom, and Backpack on Devnet.",
                style = MaterialTheme.typography.bodyMedium,
                color = ActakeColors.InkMuted
            )
        }
    }
}

@Composable
private fun FeatureLine(icon: ImageVector, title: String, subtitle: String) {
    Row(
        horizontalArrangement = Arrangement.spacedBy(12.dp),
        verticalAlignment = Alignment.Top
    ) {
        Box(
            modifier = Modifier
                .size(36.dp)
                .clip(RoundedCornerShape(10.dp))
                .background(ActakeColors.AccentOrangeSoft),
            contentAlignment = Alignment.Center
        ) {
            Icon(
                imageVector = icon,
                contentDescription = null,
                tint = ActakeColors.AccentOrange,
                modifier = Modifier.size(18.dp)
            )
        }
        Column(verticalArrangement = Arrangement.spacedBy(2.dp)) {
            Text(
                text = title,
                style = MaterialTheme.typography.titleMedium,
                fontWeight = FontWeight.SemiBold,
                color = ActakeColors.InkPrimary
            )
            Text(
                text = subtitle,
                style = MaterialTheme.typography.bodyMedium,
                color = ActakeColors.InkSecondary
            )
        }
    }
}
