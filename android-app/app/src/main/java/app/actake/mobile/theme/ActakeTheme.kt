package app.actake.mobile.theme

import androidx.compose.material3.MaterialTheme
import androidx.compose.material3.Typography
import androidx.compose.material3.lightColorScheme
import androidx.compose.runtime.Composable
import androidx.compose.ui.graphics.Color
import androidx.compose.ui.text.TextStyle
import androidx.compose.ui.text.font.FontFamily
import androidx.compose.ui.text.font.FontWeight
import androidx.compose.ui.unit.sp

object ActakeColors {
    val Canvas = Color(0xFFFAF7F3)
    val Surface = Color(0xFFFFFFFF)
    val SurfaceMuted = Color(0xFFF3ECE4)
    val Border = Color(0xFFE8E2DA)
    val InkPrimary = Color(0xFF111114)
    val InkSecondary = Color(0xFF6B6663)
    val InkMuted = Color(0xFF8C857F)
    val AccentOrange = Color(0xFFF16A2E)
    val AccentOrangeSoft = Color(0xFFFFF1EA)
    val SuccessGreen = Color(0xFF059669)
    val SuccessSoft = Color(0xFFECFDF5)
    val DangerRed = Color(0xFFDC2626)
    val DangerSoft = Color(0xFFFEF2F2)
    val DarkStage = Color(0xFF0F1014)
    val DarkSurface = Color(0xFF191B22)
}

private val ActakeLightScheme = lightColorScheme(
    primary = ActakeColors.AccentOrange,
    onPrimary = Color.White,
    primaryContainer = ActakeColors.AccentOrangeSoft,
    onPrimaryContainer = ActakeColors.InkPrimary,
    secondary = ActakeColors.InkPrimary,
    onSecondary = Color.White,
    background = ActakeColors.Canvas,
    onBackground = ActakeColors.InkPrimary,
    surface = ActakeColors.Surface,
    onSurface = ActakeColors.InkPrimary,
    surfaceVariant = ActakeColors.SurfaceMuted,
    onSurfaceVariant = ActakeColors.InkSecondary,
    outline = ActakeColors.Border,
    error = ActakeColors.DangerRed,
    onError = Color.White
)

private val ActakeTypography = Typography(
    headlineLarge = TextStyle(
        fontFamily = FontFamily.SansSerif,
        fontWeight = FontWeight.Bold,
        fontSize = 30.sp,
        lineHeight = 36.sp,
        letterSpacing = (-0.5).sp
    ),
    headlineMedium = TextStyle(
        fontFamily = FontFamily.SansSerif,
        fontWeight = FontWeight.Bold,
        fontSize = 22.sp,
        lineHeight = 28.sp,
        letterSpacing = (-0.3).sp
    ),
    titleLarge = TextStyle(
        fontFamily = FontFamily.SansSerif,
        fontWeight = FontWeight.SemiBold,
        fontSize = 18.sp,
        lineHeight = 24.sp
    ),
    titleMedium = TextStyle(
        fontFamily = FontFamily.SansSerif,
        fontWeight = FontWeight.SemiBold,
        fontSize = 15.sp,
        lineHeight = 20.sp
    ),
    bodyLarge = TextStyle(
        fontFamily = FontFamily.SansSerif,
        fontWeight = FontWeight.Normal,
        fontSize = 15.sp,
        lineHeight = 22.sp
    ),
    bodyMedium = TextStyle(
        fontFamily = FontFamily.SansSerif,
        fontWeight = FontWeight.Normal,
        fontSize = 13.sp,
        lineHeight = 19.sp
    ),
    labelLarge = TextStyle(
        fontFamily = FontFamily.SansSerif,
        fontWeight = FontWeight.SemiBold,
        fontSize = 14.sp,
        lineHeight = 18.sp
    ),
    labelSmall = TextStyle(
        fontFamily = FontFamily.Monospace,
        fontWeight = FontWeight.Medium,
        fontSize = 11.sp,
        lineHeight = 15.sp
    )
)

@Composable
fun ActakeTheme(content: @Composable () -> Unit) {
    MaterialTheme(
        colorScheme = ActakeLightScheme,
        typography = ActakeTypography,
        content = content
    )
}
