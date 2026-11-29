package app.actake.mobile.ui

import android.Manifest
import android.content.Intent
import android.content.pm.PackageManager
import android.graphics.Color as AndroidColor
import android.net.Uri
import androidx.activity.compose.rememberLauncherForActivityResult
import androidx.activity.result.contract.ActivityResultContracts
import androidx.camera.core.CameraSelector
import androidx.camera.core.Preview
import androidx.camera.lifecycle.ProcessCameraProvider
import androidx.camera.view.PreviewView
import androidx.compose.animation.core.RepeatMode
import androidx.compose.animation.core.animateFloat
import androidx.compose.animation.core.infiniteRepeatable
import androidx.compose.animation.core.rememberInfiniteTransition
import androidx.compose.animation.core.tween
import androidx.compose.foundation.BorderStroke
import androidx.compose.foundation.background
import androidx.compose.foundation.clickable
import androidx.compose.foundation.layout.Arrangement
import androidx.compose.foundation.layout.Box
import androidx.compose.foundation.layout.Column
import androidx.compose.foundation.layout.PaddingValues
import androidx.compose.foundation.layout.Row
import androidx.compose.foundation.layout.Spacer
import androidx.compose.foundation.layout.fillMaxSize
import androidx.compose.foundation.layout.fillMaxWidth
import androidx.compose.foundation.layout.height
import androidx.compose.foundation.layout.navigationBarsPadding
import androidx.compose.foundation.layout.offset
import androidx.compose.foundation.layout.padding
import androidx.compose.foundation.layout.size
import androidx.compose.foundation.layout.statusBarsPadding
import androidx.compose.foundation.lazy.LazyRow
import androidx.compose.foundation.lazy.items
import androidx.compose.foundation.shape.CircleShape
import androidx.compose.foundation.shape.RoundedCornerShape
import androidx.compose.material.icons.Icons
import androidx.compose.material.icons.rounded.CardGiftcard
import androidx.compose.material.icons.rounded.Close
import androidx.compose.material.icons.rounded.Explore
import androidx.compose.material.icons.rounded.MyLocation
import androidx.compose.material.icons.rounded.Navigation
import androidx.compose.material.icons.rounded.OpenInNew
import androidx.compose.material.icons.rounded.ViewInAr
import androidx.compose.material3.Button
import androidx.compose.material3.ButtonDefaults
import androidx.compose.material3.CircularProgressIndicator
import androidx.compose.material3.Icon
import androidx.compose.material3.IconButton
import androidx.compose.material3.MaterialTheme
import androidx.compose.material3.OutlinedButton
import androidx.compose.material3.Slider
import androidx.compose.material3.SliderDefaults
import androidx.compose.material3.Surface
import androidx.compose.material3.Text
import androidx.compose.runtime.Composable
import androidx.compose.runtime.LaunchedEffect
import androidx.compose.runtime.getValue
import androidx.compose.runtime.mutableFloatStateOf
import androidx.compose.runtime.mutableStateOf
import androidx.compose.runtime.remember
import androidx.compose.runtime.setValue
import androidx.compose.ui.Alignment
import androidx.compose.ui.Modifier
import androidx.compose.ui.draw.clip
import androidx.compose.ui.draw.rotate
import androidx.compose.ui.graphics.Color
import androidx.compose.ui.platform.LocalContext
import androidx.compose.ui.text.font.FontFamily
import androidx.compose.ui.text.font.FontWeight
import androidx.compose.ui.unit.dp
import androidx.compose.ui.viewinterop.AndroidView
import androidx.core.content.ContextCompat
import androidx.lifecycle.compose.LocalLifecycleOwner
import app.actake.mobile.data.GeoHuntDto
import app.actake.mobile.data.SensorNavigationSnapshot
import app.actake.mobile.theme.ActakeColors
import org.osmdroid.config.Configuration
import org.osmdroid.tileprovider.tilesource.TileSourceFactory
import org.osmdroid.util.GeoPoint
import org.osmdroid.views.MapView
import org.osmdroid.views.overlay.Marker
import org.osmdroid.views.overlay.Polygon
import java.util.Locale

@Composable
fun HuntsScreen(
    hunts: List<GeoHuntDto>,
    selectedHunt: GeoHuntDto?,
    loading: Boolean,
    nav: SensorNavigationSnapshot,
    arOverlayOpen: Boolean,
    claiming: Boolean,
    lastClaimSignature: String?,
    onSelectHunt: (String) -> Unit,
    onStartLiveSensors: () -> Unit,
    onEnableIndoorDemo: () -> Unit,
    onSetIndoorDemoDistance: (Double) -> Unit,
    onOpenArOverlay: (Boolean) -> Unit,
    onClaimGeoDrop: () -> Unit
) {
    val context = LocalContext.current

    LaunchedEffect(Unit) {
        Configuration.getInstance().userAgentValue = context.packageName
    }

    val locationPermissionLauncher = rememberLauncherForActivityResult(
        contract = ActivityResultContracts.RequestMultiplePermissions()
    ) { grantedMap ->
        val fineOrCoarse =
            grantedMap[Manifest.permission.ACCESS_FINE_LOCATION] == true ||
                grantedMap[Manifest.permission.ACCESS_COARSE_LOCATION] == true
        if (fineOrCoarse) {
            onStartLiveSensors()
        }
    }

    if (arOverlayOpen && selectedHunt != null) {
        ArGeoDropClaimOverlay(
            hunt = selectedHunt,
            nav = nav,
            claiming = claiming,
            onClaimTap = onClaimGeoDrop,
            onClose = { onOpenArOverlay(false) }
        )
        return
    }

    var demoDistanceSlider by remember { mutableFloatStateOf(8f) }

    Box(modifier = Modifier.fillMaxSize()) {
        // Native OpenStreetMap Canvas (osmdroid) showing real-world geofence boundary
        AndroidView(
            modifier = Modifier.fillMaxSize(),
            factory = { ctx ->
                MapView(ctx).apply {
                    setTileSource(TileSourceFactory.MAPNIK)
                    setMultiTouchControls(true)
                    controller.setZoom(16.5)
                }
            },
            update = { mapView ->
                mapView.overlays.clear()
                if (selectedHunt != null) {
                    val targetPoint = GeoPoint(selectedHunt.targetLat, selectedHunt.targetLng)
                    mapView.controller.setCenter(targetPoint)

                    val geofenceOverlay = Polygon(mapView).apply {
                        points = if (selectedHunt.geofencePolygon.size >= 3) {
                            selectedHunt.geofencePolygon.map { GeoPoint(it.lat, it.lng) }
                        } else {
                            Polygon.pointsAsCircle(targetPoint, selectedHunt.radiusMeters.toDouble())
                        }
                        fillPaint.color = AndroidColor.argb(46, 241, 106, 46)
                        outlinePaint.color = AndroidColor.rgb(241, 106, 46)
                        outlinePaint.strokeWidth = 4f
                    }
                    mapView.overlays.add(geofenceOverlay)

                    val targetMarker = Marker(mapView).apply {
                        position = targetPoint
                        title = selectedHunt.title
                        snippet = "${selectedHunt.rewardPerChest} ${selectedHunt.tokenSymbol} · ${selectedHunt.claimsRemaining} left"
                        setAnchor(Marker.ANCHOR_CENTER, Marker.ANCHOR_BOTTOM)
                    }
                    mapView.overlays.add(targetMarker)

                    if (nav.currentLat != null && nav.currentLng != null) {
                        val userMarker = Marker(mapView).apply {
                            position = GeoPoint(nav.currentLat, nav.currentLng)
                            title = if (nav.indoorDemoMode) "Indoor Demo Position" else "Your Live GPS"
                            setAnchor(Marker.ANCHOR_CENTER, Marker.ANCHOR_CENTER)
                        }
                        mapView.overlays.add(userMarker)
                    }
                }
                mapView.invalidate()
            }
        )

        // Top Horizontal Hunt Picker
        Column(
            modifier = Modifier
                .align(Alignment.TopCenter)
                .fillMaxWidth()
                .padding(top = 10.dp),
            verticalArrangement = Arrangement.spacedBy(8.dp)
        ) {
            if (loading && hunts.isEmpty()) {
                Surface(
                    shape = RoundedCornerShape(14.dp),
                    color = ActakeColors.Surface,
                    modifier = Modifier.padding(horizontal = 16.dp)
                ) {
                    Row(
                        modifier = Modifier.padding(14.dp),
                        horizontalArrangement = Arrangement.spacedBy(10.dp),
                        verticalAlignment = Alignment.CenterVertically
                    ) {
                        CircularProgressIndicator(modifier = Modifier.size(16.dp), strokeWidth = 2.dp)
                        Text("Loading GeoDrops hunts…", style = MaterialTheme.typography.bodyMedium)
                    }
                }
            } else {
                LazyRow(
                    contentPadding = PaddingValues(horizontal = 14.dp),
                    horizontalArrangement = Arrangement.spacedBy(10.dp)
                ) {
                    items(hunts, key = { it.id }) { hunt ->
                        val active = hunt.id == selectedHunt?.id
                        Surface(
                            shape = RoundedCornerShape(16.dp),
                            color = if (active) ActakeColors.InkPrimary else ActakeColors.Surface,
                            border = BorderStroke(
                                1.dp,
                                if (active) ActakeColors.AccentOrange else ActakeColors.Border
                            ),
                            modifier = Modifier.clickable { onSelectHunt(hunt.id) }
                        ) {
                            Column(modifier = Modifier.padding(horizontal = 14.dp, vertical = 10.dp)) {
                                Text(
                                    text = hunt.title,
                                    style = MaterialTheme.typography.labelLarge,
                                    color = if (active) Color.White else ActakeColors.InkPrimary
                                )
                                Text(
                                    text = "${hunt.rewardPerChest} ${hunt.tokenSymbol} · ${hunt.claimsRemaining}/${hunt.totalChests} left · ${hunt.radiusMeters}m",
                                    style = MaterialTheme.typography.labelSmall,
                                    color = if (active) Color.White.copy(alpha = 0.78f) else ActakeColors.InkSecondary
                                )
                            }
                        }
                    }
                }
            }
        }

        // Bottom Thumb-Zone Navigation & Claim Sheet
        if (selectedHunt != null) {
            Surface(
                shape = RoundedCornerShape(topStart = 24.dp, topEnd = 24.dp),
                color = ActakeColors.Surface,
                border = BorderStroke(1.dp, ActakeColors.Border),
                modifier = Modifier
                    .align(Alignment.BottomCenter)
                    .fillMaxWidth()
            ) {
                Column(
                    modifier = Modifier.padding(horizontal = 18.dp, vertical = 16.dp),
                    verticalArrangement = Arrangement.spacedBy(12.dp)
                ) {
                    Row(
                        modifier = Modifier.fillMaxWidth(),
                        horizontalArrangement = Arrangement.SpaceBetween,
                        verticalAlignment = Alignment.CenterVertically
                    ) {
                        Column(modifier = Modifier.weight(1f)) {
                            Text(
                                text = selectedHunt.landmarkName.ifBlank { selectedHunt.title },
                                style = MaterialTheme.typography.titleMedium,
                                color = ActakeColors.InkPrimary
                            )
                            val distLabel = nav.distanceToTargetMeters?.let {
                                String.format(Locale.US, "%.1f m away · ±%.0fm", it, nav.accuracyMeters)
                            } ?: "Enable GPS or Indoor Demo to navigate"
                            Text(
                                text = distLabel,
                                style = MaterialTheme.typography.labelSmall,
                                color = if (nav.insideGeofence) ActakeColors.SuccessGreen else ActakeColors.InkSecondary
                            )
                        }

                        // Live Compass Arrow pointing toward geofence target
                        val relativeBearing = (nav.bearingToTargetDeg - nav.compassHeadingDeg + 360f) % 360f
                        Box(
                            modifier = Modifier
                                .size(44.dp)
                                .clip(CircleShape)
                                .background(
                                    if (nav.insideGeofence) ActakeColors.SuccessSoft else ActakeColors.AccentOrangeSoft
                                ),
                            contentAlignment = Alignment.Center
                        ) {
                            Icon(
                                imageVector = Icons.Rounded.Navigation,
                                contentDescription = "Compass direction",
                                tint = if (nav.insideGeofence) ActakeColors.SuccessGreen else ActakeColors.AccentOrange,
                                modifier = Modifier
                                    .size(22.dp)
                                    .rotate(relativeBearing)
                            )
                        }
                    }

                    if (nav.indoorDemoMode) {
                        Column {
                            Text(
                                text = "Indoor Demo Walk Distance: ${demoDistanceSlider.toInt()}m (Target radius ${selectedHunt.radiusMeters}m)",
                                style = MaterialTheme.typography.labelSmall,
                                color = ActakeColors.InkSecondary
                            )
                            Slider(
                                value = demoDistanceSlider,
                                onValueChange = {
                                    demoDistanceSlider = it
                                    onSetIndoorDemoDistance(it.toDouble())
                                },
                                valueRange = 0f..80f,
                                colors = SliderDefaults.colors(
                                    thumbColor = ActakeColors.AccentOrange,
                                    activeTrackColor = ActakeColors.AccentOrange
                                )
                            )
                        }
                    }

                    if (!lastClaimSignature.isNullOrBlank()) {
                        OutlinedButton(
                            onClick = {
                                val url = "https://solscan.io/tx/$lastClaimSignature?cluster=devnet"
                                context.startActivity(Intent(Intent.ACTION_VIEW, Uri.parse(url)))
                            },
                            modifier = Modifier
                                .fillMaxWidth()
                                .height(46.dp),
                            shape = RoundedCornerShape(14.dp)
                        ) {
                            Icon(Icons.Rounded.OpenInNew, contentDescription = null, modifier = Modifier.size(16.dp))
                            Spacer(modifier = Modifier.size(6.dp))
                            Text("View Claim Receipt on Solscan")
                        }
                    }

                    Row(
                        modifier = Modifier.fillMaxWidth(),
                        horizontalArrangement = Arrangement.spacedBy(10.dp)
                    ) {
                        if (!nav.sensorsActive && !nav.indoorDemoMode) {
                            Button(
                                onClick = {
                                    val fineGranted = ContextCompat.checkSelfPermission(
                                        context,
                                        Manifest.permission.ACCESS_FINE_LOCATION
                                    ) == PackageManager.PERMISSION_GRANTED
                                    if (fineGranted) {
                                        onStartLiveSensors()
                                    } else {
                                        locationPermissionLauncher.launch(
                                            arrayOf(
                                                Manifest.permission.ACCESS_FINE_LOCATION,
                                                Manifest.permission.ACCESS_COARSE_LOCATION
                                            )
                                        )
                                    }
                                },
                                modifier = Modifier
                                    .weight(1f)
                                    .height(50.dp),
                                shape = RoundedCornerShape(14.dp),
                                colors = ButtonDefaults.buttonColors(containerColor = ActakeColors.InkPrimary)
                            ) {
                                Icon(Icons.Rounded.MyLocation, contentDescription = null, modifier = Modifier.size(18.dp))
                                Spacer(modifier = Modifier.size(6.dp))
                                Text("Enable GPS")
                            }

                            OutlinedButton(
                                onClick = {
                                    demoDistanceSlider = 8f
                                    onEnableIndoorDemo()
                                },
                                modifier = Modifier
                                    .weight(1f)
                                    .height(50.dp),
                                shape = RoundedCornerShape(14.dp),
                                border = BorderStroke(1.dp, ActakeColors.Border)
                            ) {
                                Icon(
                                    Icons.Rounded.Explore,
                                    contentDescription = null,
                                    tint = ActakeColors.AccentOrange,
                                    modifier = Modifier.size(18.dp)
                                )
                                Spacer(modifier = Modifier.size(6.dp))
                                Text("Indoor Demo", color = ActakeColors.InkPrimary)
                            }
                        } else {
                            Button(
                                onClick = { onOpenArOverlay(true) },
                                enabled = nav.insideGeofence,
                                modifier = Modifier
                                    .fillMaxWidth()
                                    .height(52.dp),
                                shape = RoundedCornerShape(14.dp),
                                colors = ButtonDefaults.buttonColors(
                                    containerColor = ActakeColors.AccentOrange,
                                    disabledContainerColor = ActakeColors.SurfaceMuted
                                )
                            ) {
                                Icon(Icons.Rounded.ViewInAr, contentDescription = null, modifier = Modifier.size(20.dp))
                                Spacer(modifier = Modifier.size(8.dp))
                                Text(
                                    text = if (nav.insideGeofence) {
                                        "Open AR Camera & Claim ${selectedHunt.rewardPerChest} ${selectedHunt.tokenSymbol}"
                                    } else {
                                        "Walk Within ${selectedHunt.radiusMeters}m to Unlock AR Drop"
                                    },
                                    style = MaterialTheme.typography.labelLarge
                                )
                            }
                        }
                    }
                }
            }
        }
    }
}

@Composable
private fun ArGeoDropClaimOverlay(
    hunt: GeoHuntDto,
    nav: SensorNavigationSnapshot,
    claiming: Boolean,
    onClaimTap: () -> Unit,
    onClose: () -> Unit
) {
    val context = LocalContext.current
    val lifecycleOwner = LocalLifecycleOwner.current

    var hasCamera by remember {
        mutableStateOf(
            ContextCompat.checkSelfPermission(context, Manifest.permission.CAMERA) ==
                PackageManager.PERMISSION_GRANTED
        )
    }
    val camPermLauncher = rememberLauncherForActivityResult(
        contract = ActivityResultContracts.RequestPermission()
    ) { granted -> hasCamera = granted }

    LaunchedEffect(Unit) {
        if (!hasCamera) camPermLauncher.launch(Manifest.permission.CAMERA)
    }

    val floatAnim = rememberInfiniteTransition(label = "ar_float")
    val bobOffset by floatAnim.animateFloat(
        initialValue = -10f,
        targetValue = 10f,
        animationSpec = infiniteRepeatable(
            animation = tween(1400),
            repeatMode = RepeatMode.Reverse
        ),
        label = "bob"
    )

    Box(
        modifier = Modifier
            .fillMaxSize()
            .background(ActakeColors.DarkStage)
    ) {
        if (hasCamera) {
            AndroidView(
                modifier = Modifier.fillMaxSize(),
                factory = { ctx ->
                    val previewView = PreviewView(ctx)
                    val future = ProcessCameraProvider.getInstance(ctx)
                    future.addListener(
                        {
                            val provider = future.get()
                            val preview = Preview.Builder().build().also {
                                it.surfaceProvider = previewView.surfaceProvider
                            }
                            runCatching {
                                provider.unbindAll()
                                provider.bindToLifecycle(
                                    lifecycleOwner,
                                    CameraSelector.DEFAULT_BACK_CAMERA,
                                    preview
                                )
                            }
                        },
                        ContextCompat.getMainExecutor(ctx)
                    )
                    previewView
                }
            )
        }

        // Top HUD
        Row(
            modifier = Modifier
                .fillMaxWidth()
                .statusBarsPadding()
                .padding(16.dp),
            horizontalArrangement = Arrangement.SpaceBetween,
            verticalAlignment = Alignment.CenterVertically
        ) {
            Surface(
                shape = RoundedCornerShape(14.dp),
                color = ActakeColors.DarkSurface.copy(alpha = 0.85f)
            ) {
                Column(modifier = Modifier.padding(horizontal = 14.dp, vertical = 10.dp)) {
                    Text(
                        text = hunt.title,
                        style = MaterialTheme.typography.titleMedium,
                        color = Color.White
                    )
                    Text(
                        text = String.format(
                            Locale.US,
                            "Locked · %.1fm · %s",
                            nav.distanceToTargetMeters ?: 0.0,
                            if (nav.indoorDemoMode) "Indoor Demo" else "Live GPS"
                        ),
                        style = MaterialTheme.typography.labelSmall,
                        color = ActakeColors.AccentOrange
                    )
                }
            }
            IconButton(
                onClick = onClose,
                modifier = Modifier.background(
                    ActakeColors.DarkSurface.copy(alpha = 0.85f),
                    RoundedCornerShape(12.dp)
                )
            ) {
                Icon(Icons.Rounded.Close, contentDescription = "Close AR", tint = Color.White)
            }
        }

        // Floating Interactive AR Drop Beacon in Center Viewfinder
        Surface(
            shape = CircleShape,
            color = ActakeColors.AccentOrange.copy(alpha = 0.94f),
            border = BorderStroke(3.dp, Color.White),
            modifier = Modifier
                .align(Alignment.Center)
                .offset(y = bobOffset.dp)
                .size(136.dp)
                .clickable(enabled = !claiming) { onClaimTap() }
        ) {
            Column(
                horizontalAlignment = Alignment.CenterHorizontally,
                verticalArrangement = Arrangement.Center
            ) {
                Icon(
                    imageVector = Icons.Rounded.CardGiftcard,
                    contentDescription = "Tap to claim AR GeoDrop",
                    tint = Color.White,
                    modifier = Modifier.size(44.dp)
                )
                Spacer(modifier = Modifier.height(4.dp))
                Text(
                    text = "${hunt.rewardPerChest} ${hunt.tokenSymbol}",
                    fontFamily = FontFamily.Monospace,
                    fontWeight = FontWeight.Bold,
                    color = Color.White
                )
                Text(
                    text = "TAP TO CLAIM",
                    style = MaterialTheme.typography.labelSmall,
                    color = Color.White.copy(alpha = 0.9f)
                )
            }
        }

        // Bottom Claim CTA
        Button(
            onClick = onClaimTap,
            enabled = !claiming,
            modifier = Modifier
                .align(Alignment.BottomCenter)
                .fillMaxWidth()
                .navigationBarsPadding()
                .padding(18.dp)
                .height(56.dp),
            shape = RoundedCornerShape(16.dp),
            colors = ButtonDefaults.buttonColors(containerColor = ActakeColors.AccentOrange)
        ) {
            if (claiming) {
                CircularProgressIndicator(
                    modifier = Modifier.size(20.dp),
                    color = Color.White,
                    strokeWidth = 2.dp
                )
                Spacer(modifier = Modifier.size(10.dp))
                Text("Verifying & Signing via MWA…")
            } else {
                Text("Verify Geofence & Claim on Solana Devnet", style = MaterialTheme.typography.labelLarge)
            }
        }
    }
}
