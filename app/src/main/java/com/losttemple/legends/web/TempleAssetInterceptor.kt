package com.losttemple.legends.web

import android.content.Context
import android.net.Uri
import android.webkit.WebResourceRequest
import android.webkit.WebResourceResponse
import java.io.ByteArrayInputStream
import java.io.IOException
import java.util.Locale

/**
 * Serves bundled Vite + Three.js + GLB game assets from `assets/` over a secure
 * HTTPS virtual origin so ES modules, GLTFLoader fetch(), WebGL, and localStorage
 * work reliably without file:// origin restrictions.
 */
class TempleAssetInterceptor(
    private val context: Context,
) {
    companion object {
        const val APP_HOST = "appassets.androidplatform.net"
        const val START_URL = "https://$APP_HOST/index.html"
    }

    fun isAppOrigin(uri: Uri?): Boolean {
        return uri != null &&
            uri.scheme.equals("https", ignoreCase = true) &&
            uri.host.equals(APP_HOST, ignoreCase = true)
    }

    fun shouldIntercept(request: WebResourceRequest): WebResourceResponse? {
        val uri = request.url ?: return null
        if (!isAppOrigin(uri)) {
            return null
        }

        val rawPath = uri.path.orEmpty().trimStart('/')
        val assetPath = if (rawPath.isEmpty()) "index.html" else rawPath

        // Guard against path traversal outside bundled assets.
        if (assetPath.contains("..")) {
            return errorResponse(403, "Forbidden")
        }

        return try {
            val stream = context.assets.open(assetPath)
            val mimeType = mimeTypeFor(assetPath)
            val encoding = if (isTextMime(mimeType)) "utf-8" else null
            val headers = mapOf(
                "Access-Control-Allow-Origin" to "https://$APP_HOST",
                "Cache-Control" to "no-cache",
            )
            WebResourceResponse(mimeType, encoding, 200, "OK", headers, stream)
        } catch (_: IOException) {
            errorResponse(404, "Not Found")
        }
    }

    private fun errorResponse(statusCode: Int, reason: String): WebResourceResponse {
        return WebResourceResponse(
            "text/plain",
            "utf-8",
            statusCode,
            reason,
            emptyMap(),
            ByteArrayInputStream(reason.toByteArray(Charsets.UTF_8)),
        )
    }

    private fun mimeTypeFor(path: String): String {
        val lower = path.lowercase(Locale.US)
        return when {
            lower.endsWith(".html") || lower.endsWith(".htm") -> "text/html"
            lower.endsWith(".js") || lower.endsWith(".mjs") -> "application/javascript"
            lower.endsWith(".css") -> "text/css"
            lower.endsWith(".glb") -> "model/gltf-binary"
            lower.endsWith(".gltf") -> "model/gltf+json"
            lower.endsWith(".json") -> "application/json"
            lower.endsWith(".svg") -> "image/svg+xml"
            lower.endsWith(".png") -> "image/png"
            lower.endsWith(".jpg") || lower.endsWith(".jpeg") -> "image/jpeg"
            lower.endsWith(".webp") -> "image/webp"
            lower.endsWith(".ico") -> "image/x-icon"
            lower.endsWith(".wasm") -> "application/wasm"
            lower.endsWith(".woff2") -> "font/woff2"
            lower.endsWith(".woff") -> "font/woff"
            lower.endsWith(".ttf") -> "font/ttf"
            lower.endsWith(".mp3") -> "audio/mpeg"
            lower.endsWith(".ogg") -> "audio/ogg"
            lower.endsWith(".wav") -> "audio/wav"
            else -> "application/octet-stream"
        }
    }

    private fun isTextMime(mimeType: String): Boolean {
        return mimeType.startsWith("text/") ||
            mimeType == "application/javascript" ||
            mimeType == "application/json" ||
            mimeType == "image/svg+xml" ||
            mimeType == "model/gltf+json"
    }
}
