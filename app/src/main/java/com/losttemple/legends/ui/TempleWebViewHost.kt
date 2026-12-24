package com.losttemple.legends.ui

import android.annotation.SuppressLint
import android.content.ActivityNotFoundException
import android.content.Intent
import android.net.Uri
import android.view.View
import android.view.ViewGroup
import android.graphics.Bitmap
import android.webkit.ConsoleMessage
import android.webkit.RenderProcessGoneDetail
import android.webkit.ValueCallback
import android.webkit.WebChromeClient
import android.webkit.WebResourceError
import android.webkit.WebResourceRequest
import android.webkit.WebResourceResponse
import android.webkit.WebSettings
import android.webkit.WebView
import android.webkit.WebViewClient
import androidx.activity.compose.BackHandler
import androidx.activity.compose.rememberLauncherForActivityResult
import androidx.activity.result.PickVisualMediaRequest
import androidx.activity.result.contract.ActivityResultContracts
import androidx.compose.foundation.background
import androidx.compose.foundation.layout.Arrangement
import androidx.compose.foundation.layout.Box
import androidx.compose.foundation.layout.Column
import androidx.compose.foundation.layout.Spacer
import androidx.compose.foundation.layout.fillMaxSize
import androidx.compose.foundation.layout.height
import androidx.compose.foundation.layout.padding
import androidx.compose.foundation.layout.safeDrawingPadding
import androidx.compose.foundation.layout.widthIn
import androidx.compose.material3.Button
import androidx.compose.material3.Card
import androidx.compose.material3.CardDefaults
import androidx.compose.material3.CircularProgressIndicator
import androidx.compose.material3.MaterialTheme
import androidx.compose.material3.Text
import androidx.compose.runtime.Composable
import androidx.compose.runtime.DisposableEffect
import androidx.compose.runtime.getValue
import androidx.compose.runtime.key
import androidx.compose.runtime.mutableIntStateOf
import androidx.compose.runtime.mutableStateOf
import androidx.compose.runtime.remember
import androidx.compose.runtime.setValue
import androidx.compose.ui.Alignment
import androidx.compose.ui.Modifier
import androidx.compose.ui.graphics.toArgb
import androidx.compose.ui.platform.LocalContext
import androidx.compose.ui.platform.testTag
import androidx.compose.ui.res.stringResource
import androidx.compose.ui.text.style.TextAlign
import androidx.compose.ui.unit.dp
import androidx.compose.ui.viewinterop.AndroidView
import androidx.lifecycle.Lifecycle
import androidx.lifecycle.LifecycleEventObserver
import androidx.lifecycle.compose.LocalLifecycleOwner
import com.losttemple.legends.R
import com.losttemple.legends.bridge.TempleNativeBridge
import com.losttemple.legends.web.TempleAssetInterceptor

private const val NATIVE_BRIDGE_NAME = "TempleNative"
private const val VIBRATE_SHIM_JS = """
(function() {
  if (window.TempleNative && typeof window.TempleNative.vibrate === 'function') {
    var nativeVibrate = function(pattern) {
      try {
        var ms = Array.isArray(pattern) ? Number(pattern[0] || 0) : Number(pattern || 0);
        if (Number.isFinite(ms) && ms > 0) {
          window.TempleNative.vibrate(Math.round(ms));
          return true;
        }
      } catch (_) {}
      return false;
    };
    try {
      Object.defineProperty(navigator, 'vibrate', {
        value: nativeVibrate,
        configurable: true,
        writable: true
      });
    } catch (_) {
      navigator.vibrate = nativeVibrate;
    }
  }
})();
"""

private sealed interface TempleLoadState {
    data object Loading : TempleLoadState
    data object Ready : TempleLoadState
    data class Error(val detail: String) : TempleLoadState
}

@SuppressLint("SetJavaScriptEnabled")
@Composable
fun TempleWebViewHost(
    modifier: Modifier = Modifier,
) {
    val context = LocalContext.current
    val lifecycleOwner = LocalLifecycleOwner.current
    val backgroundColorInt = MaterialTheme.colorScheme.background.toArgb()
    val assetInterceptor = remember(context) { TempleAssetInterceptor(context.applicationContext) }

    var loadState by remember { mutableStateOf<TempleLoadState>(TempleLoadState.Loading) }
    var webViewRef by remember { mutableStateOf<WebView?>(null) }
    var reloadGeneration by remember { mutableIntStateOf(0) }
    var pendingFileCallback by remember { mutableStateOf<ValueCallback<Array<Uri>>?>(null) }

    val audioPickerLauncher = rememberLauncherForActivityResult(
        contract = ActivityResultContracts.OpenMultipleDocuments(),
    ) { uris: List<Uri> ->
        val callback = pendingFileCallback
        pendingFileCallback = null
        if (callback != null) {
            if (uris.isNotEmpty()) {
                uris.forEach { uri ->
                    try {
                        context.contentResolver.takePersistableUriPermission(
                            uri,
                            Intent.FLAG_GRANT_READ_URI_PERMISSION,
                        )
                    } catch (_: Exception) {
                        // Temporary read grant from document picker is sufficient for session playback.
                    }
                }
                callback.onReceiveValue(uris.toTypedArray())
            } else {
                callback.onReceiveValue(null)
            }
        }
    }

    val imagePickerLauncher = rememberLauncherForActivityResult(
        contract = ActivityResultContracts.PickVisualMedia(),
    ) { uri: Uri? ->
        val callback = pendingFileCallback
        pendingFileCallback = null
        if (callback != null) {
            if (uri != null) {
                callback.onReceiveValue(arrayOf(uri))
            } else {
                callback.onReceiveValue(null)
            }
        }
    }

    val imageFallbackLauncher = rememberLauncherForActivityResult(
        contract = ActivityResultContracts.OpenDocument(),
    ) { uri: Uri? ->
        val callback = pendingFileCallback
        pendingFileCallback = null
        if (callback != null) {
            if (uri != null) {
                callback.onReceiveValue(arrayOf(uri))
            } else {
                callback.onReceiveValue(null)
            }
        }
    }

    // Forward hardware/gesture Back press to the game so active runs pause cleanly
    // instead of abruptly closing the activity mid-run.
    BackHandler(enabled = loadState is TempleLoadState.Ready) {
        webViewRef?.evaluateJavascript(
            """
            (function() {
              var ev = new KeyboardEvent('keydown', { key: 'Escape', code: 'Escape', bubbles: true });
              window.dispatchEvent(ev);
            })();
            """.trimIndent(),
            null,
        )
    }

    DisposableEffect(lifecycleOwner, webViewRef) {
        val observer = LifecycleEventObserver { _, event ->
            val wv = webViewRef ?: return@LifecycleEventObserver
            when (event) {
                Lifecycle.Event.ON_RESUME -> {
                    wv.onResume()
                    wv.resumeTimers()
                }
                Lifecycle.Event.ON_PAUSE -> {
                    wv.evaluateJavascript("window.dispatchEvent(new Event('blur'));", null)
                    wv.onPause()
                    wv.pauseTimers()
                }
                else -> Unit
            }
        }
        lifecycleOwner.lifecycle.addObserver(observer)
        onDispose {
            lifecycleOwner.lifecycle.removeObserver(observer)
        }
    }

    DisposableEffect(Unit) {
        onDispose {
            pendingFileCallback?.onReceiveValue(null)
            pendingFileCallback = null
            webViewRef?.let { wv ->
                wv.removeJavascriptInterface(NATIVE_BRIDGE_NAME)
                wv.stopLoading()
                wv.destroy()
            }
            webViewRef = null
        }
    }

    Box(
        modifier = modifier
            .fillMaxSize()
            .background(MaterialTheme.colorScheme.background)
            .safeDrawingPadding(),
    ) {
        key(reloadGeneration) {
        AndroidView(
            modifier = Modifier
                .fillMaxSize()
                .testTag("temple_game_webview"),
            factory = { ctx ->
                WebView(ctx).apply {
                    layoutParams = ViewGroup.LayoutParams(
                        ViewGroup.LayoutParams.MATCH_PARENT,
                        ViewGroup.LayoutParams.MATCH_PARENT,
                    )
                    setBackgroundColor(backgroundColorInt)
                    overScrollMode = View.OVER_SCROLL_NEVER
                    setLayerType(View.LAYER_TYPE_HARDWARE, null)

                    settings.apply {
                        javaScriptEnabled = true
                        domStorageEnabled = true
                        databaseEnabled = true
                        mediaPlaybackRequiresUserGesture = false
                        useWideViewPort = true
                        loadWithOverviewMode = true
                        setSupportZoom(false)
                        builtInZoomControls = false
                        displayZoomControls = false
                        allowFileAccess = false
                        allowContentAccess = true
                        cacheMode = WebSettings.LOAD_DEFAULT
                    }

                    addJavascriptInterface(
                        TempleNativeBridge(ctx.applicationContext),
                        NATIVE_BRIDGE_NAME,
                    )

                    webChromeClient = object : WebChromeClient() {
                        override fun onConsoleMessage(consoleMessage: ConsoleMessage?): Boolean {
                            return true
                        }

                        override fun onShowFileChooser(
                            webView: WebView?,
                            filePathCallback: ValueCallback<Array<Uri>>?,
                            fileChooserParams: FileChooserParams?,
                        ): Boolean {
                            pendingFileCallback?.onReceiveValue(null)
                            pendingFileCallback = filePathCallback
                            val acceptTypes = fileChooserParams?.acceptTypes.orEmpty()
                            val wantsImage = acceptTypes.any { raw ->
                                val normalized = raw.trim().lowercase()
                                normalized.startsWith("image/") ||
                                    normalized == ".jpg" ||
                                    normalized == ".jpeg" ||
                                    normalized == ".png"
                            }
                            return try {
                                if (wantsImage) {
                                    try {
                                        imagePickerLauncher.launch(
                                            PickVisualMediaRequest(
                                                ActivityResultContracts.PickVisualMedia.ImageOnly,
                                            ),
                                        )
                                    } catch (_: ActivityNotFoundException) {
                                        imageFallbackLauncher.launch(
                                            arrayOf("image/jpeg", "image/png", "image/*"),
                                        )
                                    }
                                } else {
                                    audioPickerLauncher.launch(
                                        arrayOf(
                                            "audio/*",
                                            "application/ogg",
                                            "application/x-ogg",
                                            "application/flac",
                                            "application/x-flac",
                                            "video/webm",
                                            "application/octet-stream",
                                        ),
                                    )
                                }
                                true
                            } catch (_: ActivityNotFoundException) {
                                pendingFileCallback?.onReceiveValue(null)
                                pendingFileCallback = null
                                false
                            }
                        }
                    }

                    webViewClient = object : WebViewClient() {
                        override fun shouldInterceptRequest(
                            view: WebView?,
                            request: WebResourceRequest?,
                        ): WebResourceResponse? {
                            if (request == null) return null
                            return assetInterceptor.shouldIntercept(request)
                        }

                        override fun shouldOverrideUrlLoading(
                            view: WebView?,
                            request: WebResourceRequest?,
                        ): Boolean {
                            // Keep navigation locked to the local app origin.
                            return !assetInterceptor.isAppOrigin(request?.url)
                        }

                        override fun onPageStarted(
                            view: WebView?,
                            url: String?,
                            favicon: Bitmap?,
                        ) {
                            super.onPageStarted(view, url, favicon)
                            if (assetInterceptor.isAppOrigin(url?.let(Uri::parse))) {
                                view?.evaluateJavascript(VIBRATE_SHIM_JS, null)
                            }
                        }

                        override fun onPageFinished(view: WebView?, url: String?) {
                            super.onPageFinished(view, url)
                            if (assetInterceptor.isAppOrigin(url?.let(Uri::parse))) {
                                view?.evaluateJavascript(VIBRATE_SHIM_JS, null)
                            }
                            if (loadState !is TempleLoadState.Error) {
                                loadState = TempleLoadState.Ready
                            }
                        }

                        override fun onReceivedError(
                            view: WebView?,
                            request: WebResourceRequest?,
                            error: WebResourceError?,
                        ) {
                            super.onReceivedError(view, request, error)
                            if (request?.isForMainFrame == true) {
                                loadState = TempleLoadState.Error(
                                    error?.description?.toString().orEmpty(),
                                )
                            }
                        }

                        override fun onReceivedHttpError(
                            view: WebView?,
                            request: WebResourceRequest?,
                            errorResponse: WebResourceResponse?,
                        ) {
                            super.onReceivedHttpError(view, request, errorResponse)
                            if (request?.isForMainFrame == true && (errorResponse?.statusCode ?: 0) >= 400) {
                                loadState = TempleLoadState.Error(
                                    errorResponse?.reasonPhrase.orEmpty(),
                                )
                            }
                        }

                        override fun onRenderProcessGone(
                            view: WebView?,
                            detail: RenderProcessGoneDetail?,
                        ): Boolean {
                            view?.removeJavascriptInterface(NATIVE_BRIDGE_NAME)
                            view?.destroy()
                            webViewRef = null
                            loadState = TempleLoadState.Error("")
                            return true
                        }
                    }

                    webViewRef = this
                    loadUrl(TempleAssetInterceptor.START_URL)
                }
            },
        )
        }

        when (val state = loadState) {
            is TempleLoadState.Loading -> {
                Box(
                    modifier = Modifier
                        .fillMaxSize()
                        .background(MaterialTheme.colorScheme.background),
                    contentAlignment = Alignment.Center,
                ) {
                    Column(
                        horizontalAlignment = Alignment.CenterHorizontally,
                        verticalArrangement = Arrangement.Center,
                    ) {
                        CircularProgressIndicator(
                            color = MaterialTheme.colorScheme.primary,
                        )
                        Spacer(modifier = Modifier.height(16.dp))
                        Text(
                            text = stringResource(R.string.loading_temple_world),
                            style = MaterialTheme.typography.bodyMedium,
                            color = MaterialTheme.colorScheme.onSurfaceVariant,
                        )
                    }
                }
            }

            is TempleLoadState.Error -> {
                Box(
                    modifier = Modifier
                        .fillMaxSize()
                        .background(MaterialTheme.colorScheme.background)
                        .padding(24.dp),
                    contentAlignment = Alignment.Center,
                ) {
                    Card(
                        modifier = Modifier.widthIn(max = 420.dp),
                        colors = CardDefaults.cardColors(
                            containerColor = MaterialTheme.colorScheme.surface,
                        ),
                        shape = MaterialTheme.shapes.medium,
                    ) {
                        Column(
                            modifier = Modifier.padding(24.dp),
                            horizontalAlignment = Alignment.CenterHorizontally,
                        ) {
                            Text(
                                text = stringResource(R.string.error_load_title),
                                style = MaterialTheme.typography.headlineSmall,
                                color = MaterialTheme.colorScheme.primary,
                                textAlign = TextAlign.Center,
                            )
                            Spacer(modifier = Modifier.height(10.dp))
                            Text(
                                text = state.detail.ifBlank {
                                    stringResource(R.string.error_load_message)
                                },
                                style = MaterialTheme.typography.bodyMedium,
                                color = MaterialTheme.colorScheme.onSurfaceVariant,
                                textAlign = TextAlign.Center,
                            )
                            Spacer(modifier = Modifier.height(20.dp))
                            Button(
                                onClick = {
                                    loadState = TempleLoadState.Loading
                                    val wv = webViewRef
                                    if (wv != null) {
                                        wv.loadUrl(TempleAssetInterceptor.START_URL)
                                    } else {
                                        reloadGeneration += 1
                                    }
                                },
                                modifier = Modifier.testTag("reload_temple_button"),
                            ) {
                                Text(text = stringResource(R.string.action_retry))
                            }
                        }
                    }
                }
            }

            is TempleLoadState.Ready -> Unit
        }
    }
}
