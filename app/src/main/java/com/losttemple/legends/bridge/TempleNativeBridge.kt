package com.losttemple.legends.bridge

import android.content.Context
import android.os.Build
import android.os.VibrationEffect
import android.os.Vibrator
import android.os.VibratorManager
import android.webkit.JavascriptInterface

/**
 * Lightweight JS-to-Android bridge for hardware haptics requested by the game
 * engine via navigator.vibrate(ms), honoring the in-game vibration setting.
 */
class TempleNativeBridge(
    private val context: Context,
) {
    @JavascriptInterface
    fun vibrate(durationMs: Long) {
        val clamped = durationMs.coerceIn(10L, 500L)
        try {
            val vibrator = getVibrator() ?: return
            if (!vibrator.hasVibrator()) return
            if (Build.VERSION.SDK_INT >= Build.VERSION_CODES.O) {
                vibrator.vibrate(
                    VibrationEffect.createOneShot(clamped, VibrationEffect.DEFAULT_AMPLITUDE),
                )
            } else {
                @Suppress("DEPRECATION")
                vibrator.vibrate(clamped)
            }
        } catch (_: SecurityException) {
            // Gracefully ignore if vibration is restricted by device policy.
        }
    }

    private fun getVibrator(): Vibrator? {
        return if (Build.VERSION.SDK_INT >= Build.VERSION_CODES.S) {
            val manager = context.getSystemService(Context.VIBRATOR_MANAGER_SERVICE) as? VibratorManager
            manager?.defaultVibrator
        } else {
            @Suppress("DEPRECATION")
            context.getSystemService(Context.VIBRATOR_SERVICE) as? Vibrator
        }
    }
}
