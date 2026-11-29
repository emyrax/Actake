package app.actake.mobile.sensors

import android.annotation.SuppressLint
import android.content.Context
import android.hardware.Sensor
import android.hardware.SensorEvent
import android.hardware.SensorEventListener
import android.hardware.SensorManager
import android.os.Looper
import app.actake.mobile.data.GeoPointDto
import com.google.android.gms.location.LocationCallback
import com.google.android.gms.location.LocationRequest
import com.google.android.gms.location.LocationResult
import com.google.android.gms.location.LocationServices
import com.google.android.gms.location.Priority
import kotlin.math.atan2
import kotlin.math.cos
import kotlin.math.pow
import kotlin.math.sin
import kotlin.math.sqrt

/**
 * Strictly opt-in native GPS (FusedLocationProvider) + hardware magnetometer compass manager.
 * Remains completely dormant until the user explicitly activates sensors inside a GeoDrop hunt.
 */
class LocationCompassManager(context: Context) : SensorEventListener {
    private val appContext = context.applicationContext
    private val fusedClient = LocationServices.getFusedLocationProviderClient(appContext)
    private val sensorManager = appContext.getSystemService(Context.SENSOR_SERVICE) as SensorManager

    private var onLocationUpdate: ((lat: Double, lng: Double, accuracy: Float) -> Unit)? = null
    private var onHeadingUpdate: ((headingDeg: Float) -> Unit)? = null
    private var active = false

    private val rotationMatrix = FloatArray(9)
    private val orientationAngles = FloatArray(3)
    private var smoothedHeading = 0f

    private val locationCallback = object : LocationCallback() {
        override fun onLocationResult(result: LocationResult) {
            val loc = result.lastLocation ?: return
            onLocationUpdate?.invoke(loc.latitude, loc.longitude, loc.accuracy)
        }
    }

    @SuppressLint("MissingPermission")
    fun start(
        onLocation: (lat: Double, lng: Double, accuracy: Float) -> Unit,
        onHeading: (headingDeg: Float) -> Unit
    ) {
        if (active) return
        active = true
        onLocationUpdate = onLocation
        onHeadingUpdate = onHeading

        val req = LocationRequest.Builder(Priority.PRIORITY_HIGH_ACCURACY, 1500L)
            .setMinUpdateIntervalMillis(800L)
            .build()

        runCatching {
            fusedClient.requestLocationUpdates(req, locationCallback, Looper.getMainLooper())
            fusedClient.lastLocation.addOnSuccessListener { loc ->
                if (loc != null) {
                    onLocation(loc.latitude, loc.longitude, loc.accuracy)
                }
            }
        }

        val rotSensor = sensorManager.getDefaultSensor(Sensor.TYPE_ROTATION_VECTOR)
        if (rotSensor != null) {
            sensorManager.registerListener(this, rotSensor, SensorManager.SENSOR_DELAY_UI)
        }
    }

    fun stop() {
        if (!active) return
        active = false
        runCatching { fusedClient.removeLocationUpdates(locationCallback) }
        runCatching { sensorManager.unregisterListener(this) }
        onLocationUpdate = null
        onHeadingUpdate = null
    }

    override fun onSensorChanged(event: SensorEvent) {
        if (event.sensor.type == Sensor.TYPE_ROTATION_VECTOR) {
            SensorManager.getRotationMatrixFromVector(rotationMatrix, event.values)
            SensorManager.getOrientation(rotationMatrix, orientationAngles)
            val rawDeg = ((Math.toDegrees(orientationAngles[0].toDouble()) + 360.0) % 360.0).toFloat()
            val delta = ((rawDeg - smoothedHeading + 540f) % 360f) - 180f
            smoothedHeading = (smoothedHeading + delta * 0.25f + 360f) % 360f
            onHeadingUpdate?.invoke(smoothedHeading)
        }
    }

    override fun onAccuracyChanged(sensor: Sensor?, accuracy: Int) = Unit

    companion object {
        private const val EARTH_RADIUS_M = 6_371_000.0

        fun haversineMeters(lat1: Double, lng1: Double, lat2: Double, lng2: Double): Double {
            val dLat = Math.toRadians(lat2 - lat1)
            val dLng = Math.toRadians(lng2 - lng1)
            val a = sin(dLat / 2).pow(2) +
                cos(Math.toRadians(lat1)) * cos(Math.toRadians(lat2)) * sin(dLng / 2).pow(2)
            return 2 * EARTH_RADIUS_M * atan2(sqrt(a), sqrt((1.0 - a).coerceAtLeast(0.0)))
        }

        fun forwardBearingDeg(lat1: Double, lng1: Double, lat2: Double, lng2: Double): Float {
            val phi1 = Math.toRadians(lat1)
            val phi2 = Math.toRadians(lat2)
            val lambda = Math.toRadians(lng2 - lng1)
            val y = sin(lambda) * cos(phi2)
            val x = cos(phi1) * sin(phi2) - sin(phi1) * cos(phi2) * cos(lambda)
            return ((Math.toDegrees(atan2(y, x)) + 360.0) % 360.0).toFloat()
        }

        fun isInsidePolygon(lat: Double, lng: Double, polygon: List<GeoPointDto>): Boolean {
            if (polygon.size < 3) return false
            var inside = false
            var j = polygon.lastIndex
            for (i in polygon.indices) {
                val yi = polygon[i].lat
                val xi = polygon[i].lng
                val yj = polygon[j].lat
                val xj = polygon[j].lng
                val intersects = ((yi > lat) != (yj > lat)) &&
                    (lng < (xj - xi) * (lat - yi) / ((yj - yi).takeIf { it != 0.0 } ?: 1e-12) + xi)
                if (intersects) inside = !inside
                j = i
            }
            return inside
        }
    }
}
