package com.losttemple.legends.ui.theme

import androidx.compose.foundation.shape.RoundedCornerShape
import androidx.compose.material3.MaterialTheme
import androidx.compose.material3.Shapes
import androidx.compose.material3.Typography
import androidx.compose.material3.darkColorScheme
import androidx.compose.runtime.Composable
import androidx.compose.ui.graphics.Color
import androidx.compose.ui.text.TextStyle
import androidx.compose.ui.text.font.FontFamily
import androidx.compose.ui.text.font.FontWeight
import androidx.compose.ui.unit.dp
import androidx.compose.ui.unit.sp

private val TempleGold = Color(0xFFE7BC55)
private val TempleGoldDark = Color(0xFF14110B)
private val TempleGoldContainer = Color(0xFF3A2D12)
private val TempleGoldLight = Color(0xFFF7DC8C)
private val TempleJade = Color(0xFF44A876)
private val TempleJadeDark = Color(0xFF0A1F14)
private val TempleBg = Color(0xFF0C0F0D)
private val TempleSurface = Color(0xFF141916)
private val TempleSurfaceVariant = Color(0xFF1E2621)
private val TempleOnBg = Color(0xFFF3ECE0)
private val TempleOnSurfaceVariant = Color(0xFFC7C0B2)
private val TempleOutline = Color(0xFF5A4A27)
private val TempleError = Color(0xFFFFB4AB)
private val TempleOnError = Color(0xFF690005)

private val TempleDarkColorScheme = darkColorScheme(
    primary = TempleGold,
    onPrimary = TempleGoldDark,
    primaryContainer = TempleGoldContainer,
    onPrimaryContainer = TempleGoldLight,
    secondary = TempleJade,
    onSecondary = TempleJadeDark,
    background = TempleBg,
    onBackground = TempleOnBg,
    surface = TempleSurface,
    onSurface = TempleOnBg,
    surfaceVariant = TempleSurfaceVariant,
    onSurfaceVariant = TempleOnSurfaceVariant,
    outline = TempleOutline,
    error = TempleError,
    onError = TempleOnError,
)

private val TempleTypography = Typography(
    headlineSmall = TextStyle(
        fontFamily = FontFamily.Serif,
        fontWeight = FontWeight.Bold,
        fontSize = 22.sp,
        lineHeight = 28.sp,
        letterSpacing = 0.8.sp,
    ),
    titleLarge = TextStyle(
        fontFamily = FontFamily.Serif,
        fontWeight = FontWeight.Bold,
        fontSize = 20.sp,
        lineHeight = 26.sp,
        letterSpacing = 0.4.sp,
    ),
    titleMedium = TextStyle(
        fontFamily = FontFamily.SansSerif,
        fontWeight = FontWeight.SemiBold,
        fontSize = 16.sp,
        lineHeight = 22.sp,
    ),
    bodyLarge = TextStyle(
        fontFamily = FontFamily.SansSerif,
        fontWeight = FontWeight.Normal,
        fontSize = 16.sp,
        lineHeight = 24.sp,
    ),
    bodyMedium = TextStyle(
        fontFamily = FontFamily.SansSerif,
        fontWeight = FontWeight.Normal,
        fontSize = 14.sp,
        lineHeight = 20.sp,
    ),
    labelLarge = TextStyle(
        fontFamily = FontFamily.SansSerif,
        fontWeight = FontWeight.Bold,
        fontSize = 14.sp,
        lineHeight = 20.sp,
        letterSpacing = 0.5.sp,
    ),
)

private val TempleShapes = Shapes(
    small = RoundedCornerShape(10.dp),
    medium = RoundedCornerShape(16.dp),
    large = RoundedCornerShape(24.dp),
)

@Composable
fun LegendsTempleTheme(
    content: @Composable () -> Unit,
) {
    MaterialTheme(
        colorScheme = TempleDarkColorScheme,
        typography = TempleTypography,
        shapes = TempleShapes,
        content = content,
    )
}
