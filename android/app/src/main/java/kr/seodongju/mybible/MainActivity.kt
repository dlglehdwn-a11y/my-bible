package kr.seodongju.mybible

import android.Manifest
import android.annotation.SuppressLint
import android.app.Activity
import android.app.AlertDialog
import android.content.ComponentName
import android.content.Context
import android.content.Intent
import android.content.pm.ApplicationInfo
import android.content.pm.PackageManager
import android.graphics.Color
import android.net.Uri
import android.os.Build
import android.os.Bundle
import android.os.Handler
import android.os.Looper
import android.os.PowerManager
import android.os.SystemClock
import android.provider.Settings
import android.view.ViewGroup
import android.webkit.JavascriptInterface
import android.webkit.WebChromeClient
import android.webkit.WebResourceError
import android.webkit.WebResourceRequest
import android.webkit.WebSettings
import android.webkit.WebView
import android.webkit.WebViewClient
import android.widget.FrameLayout
import android.widget.Toast
import androidx.core.content.ContextCompat
import androidx.media3.common.C
import androidx.media3.common.MediaItem
import androidx.media3.common.MediaMetadata
import androidx.media3.common.Player
import androidx.media3.session.MediaController
import androidx.media3.session.SessionToken
import com.google.common.util.concurrent.ListenableFuture
import org.json.JSONObject

/**
 * 나의성경 안드로이드 앱 — WebView(기존 웹앱 화면) + 네이티브 Media3 재생 브리지.
 *
 *  · 화면·본문·검색·노트는 https://dlglehdwn-a11y.github.io/my-bible/ 를 WebView 로 띄운다(늘 최신 웹앱, 서비스 워커·IndexedDB 그대로 사용).
 *  · AI 음성 MP3 재생만 window.MyBibleNative 브리지로 PlaybackService(ExoPlayer + MediaSessionService)에 넘긴다.
 *    → 브라우저 크롬에서 겪던 "백그라운드에서 소리만 묵음" 문제를 피하기 위해 재생은 네이티브가 맡는다.
 *  · 재생 상태·위치·장 끝·오류는 0.3초마다 window.__myBibleNativeEvent(json) 으로 웹에 알려 준다.
 */
class MainActivity : Activity() {

    private var webView: WebView? = null
    private val main = Handler(Looper.getMainLooper())
    private val bridge = NativeBridge()

    @Volatile
    private var snapshot =
        "{\"state\":\"idle\",\"position\":0,\"duration\":0,\"buffered\":0,\"rate\":1,\"hasMedia\":false,\"error\":\"\"}"
    private var lastState = "idle"
    private var lastPosAt = 0L
    private var tickerOn = false

    /** Media3 MediaSession 정식 연결 — 이 컨트롤러가 연결되어야 서비스가 세션을 등록하고
     *  미디어 알림·포그라운드 승격(MediaNotificationManager)이 동작한다. */
    private var controllerFuture: ListenableFuture<MediaController>? = null
    private var mediaController: MediaController? = null

    private val ticker = object : Runnable {
        override fun run() {
            if (!tickerOn) return
            try {
                pump()
            } catch (_: Throwable) {
            }
            main.postDelayed(this, 300)
        }
    }

    @SuppressLint("SetJavaScriptEnabled")
    override fun onCreate(savedInstanceState: Bundle?) {
        super.onCreate(savedInstanceState)

        val root = FrameLayout(this)
        val wv = WebView(this)
        wv.setBackgroundColor(Color.parseColor("#f4eddf"))
        root.addView(
            wv,
            FrameLayout.LayoutParams(
                ViewGroup.LayoutParams.MATCH_PARENT,
                ViewGroup.LayoutParams.MATCH_PARENT
            )
        )
        setContentView(root)
        webView = wv

        val s = wv.settings
        s.javaScriptEnabled = true
        s.domStorageEnabled = true
        s.databaseEnabled = true
        s.mediaPlaybackRequiresUserGesture = false
        s.useWideViewPort = true
        s.loadWithOverviewMode = true
        s.cacheMode = WebSettings.LOAD_DEFAULT
        s.allowFileAccess = false
        s.allowContentAccess = false
        s.userAgentString = s.userAgentString + " MyBibleAndroid/1.0"

        if ((applicationInfo.flags and ApplicationInfo.FLAG_DEBUGGABLE) != 0) {
            WebView.setWebContentsDebuggingEnabled(true)
        }

        wv.addJavascriptInterface(bridge, "MyBibleNative")
        wv.webChromeClient = WebChromeClient()
        wv.webViewClient = object : WebViewClient() {
            override fun shouldOverrideUrlLoading(view: WebView?, request: WebResourceRequest?): Boolean {
                val url = request?.url?.toString() ?: return false
                if (url.startsWith(START_URL)) return false
                // 사이트 밖의 링크는 기본 브라우저로 넘긴다
                try {
                    startActivity(Intent(Intent.ACTION_VIEW, Uri.parse(url)))
                } catch (_: Throwable) {
                }
                return true
            }

            override fun onReceivedError(
                view: WebView?,
                request: WebResourceRequest?,
                error: WebResourceError?
            ) {
                if (request?.isForMainFrame == true) {
                    val html = "<!doctype html><html><head><meta charset='utf-8'>" +
                        "<meta name='viewport' content='width=device-width,initial-scale=1'></head>" +
                        "<body style='margin:0;font-family:sans-serif;background:#f4eddf;color:#241d13;text-align:center;padding:72px 24px'>" +
                        "<h2 style='margin:0 0 12px'>나의성경</h2>" +
                        "<p style='color:#6d5c46;line-height:1.7'>인터넷에 연결되지 않아 앱을 불러오지 못했습니다.<br>잠시 뒤 다시 시도해 주세요.</p>" +
                        "<p style='margin-top:28px'><button onclick='MyBibleNative.reload()' " +
                        "style='font-size:18px;padding:12px 28px;border:0;border-radius:10px;background:#8e2f22;color:#fff'>다시 시도</button></p>" +
                        "</body></html>"
                    view?.loadDataWithBaseURL(START_URL, html, "text/html", "utf-8", null)
                }
            }
        }

        if (savedInstanceState == null || wv.restoreState(savedInstanceState) == null) {
            wv.loadUrl(START_URL)
        }

        connectMediaSession()
        askNotificationPermission()

        tickerOn = true
        main.post(ticker)
    }

    override fun onSaveInstanceState(outState: Bundle) {
        super.onSaveInstanceState(outState)
        try {
            webView?.saveState(outState)
        } catch (_: Throwable) {
        }
    }

    @Deprecated("Deprecated in Java")
    override fun onBackPressed() {
        val wv = webView
        if (wv != null && wv.canGoBack()) wv.goBack() else finish()
    }

    override fun onDestroy() {
        tickerOn = false
        main.removeCallbacks(ticker)
        if (isFinishing) {
            // 뒤로가기로 앱을 닫으면 재생도 멈춘다(홈 버튼으로 내려가면 백그라운드 재생 계속)
            stopPlayback()
        }
        // MediaController 연결 해제(재생 중 서비스는 startForegroundService 로 띄운 것이라 계속 유지된다)
        try {
            val f = controllerFuture
            if (f != null) {
                MediaController.releaseFuture(f)
            } else {
                mediaController?.release()
            }
        } catch (_: Throwable) {
        }
        controllerFuture = null
        mediaController = null
        try {
            webView?.destroy()
        } catch (_: Throwable) {
        }
        webView = null
        super.onDestroy()
    }

    // ── Media3 MediaSession 정식 연결 ────────────────────────────────────────────

    private fun connectMediaSession() {
        if (controllerFuture != null) return
        try {
            val token = SessionToken(this, ComponentName(this, PlaybackService::class.java))
            val future = MediaController.Builder(this, token).buildAsync()
            controllerFuture = future
            future.addListener(
                {
                    try {
                        mediaController = future.get()
                    } catch (_: Throwable) {
                        controllerFuture = null
                    }
                },
                ContextCompat.getMainExecutor(this)
            )
        } catch (_: Throwable) {
        }
    }

    private fun askNotificationPermission() {
        if (Build.VERSION.SDK_INT >= Build.VERSION_CODES.TIRAMISU) {
            if (checkSelfPermission(Manifest.permission.POST_NOTIFICATIONS) != PackageManager.PERMISSION_GRANTED) {
                try {
                    requestPermissions(arrayOf(Manifest.permission.POST_NOTIFICATIONS), 101)
                } catch (_: Throwable) {
                }
            }
        }
    }

    private fun toast(msg: String) {
        try {
            Toast.makeText(this, msg, Toast.LENGTH_SHORT).show()
        } catch (_: Throwable) {
        }
    }

    // ── 재생 상태 → 웹(WebView) 이벤트 ──────────────────────────────────────────

    private fun snapshotJson(
        state: String,
        pos: Double,
        dur: Double,
        buf: Double,
        rate: Double,
        hasMedia: Boolean,
        err: String
    ) {
        val o = JSONObject()
        o.put("state", state)
        o.put("position", round2(pos))
        o.put("duration", round2(dur))
        o.put("buffered", round2(buf))
        o.put("rate", rate)
        o.put("hasMedia", hasMedia)
        o.put("error", err)
        snapshot = o.toString()
    }

    private fun round2(v: Double): Double = Math.round(v * 100.0) / 100.0

    private fun sendEvent(json: String) {
        val wv = webView ?: return
        try {
            wv.evaluateJavascript(
                "(function(){try{window.__myBibleNativeEvent&&window.__myBibleNativeEvent(" +
                    JSONObject.quote(json) + ")}catch(e){}})()",
                null
            )
        } catch (_: Throwable) {
        }
    }

    private fun pump() {
        val p = PlaybackService.instance?.player
        if (p == null) {
            if (lastState != "idle") {
                lastState = "idle"
                snapshotJson("idle", 0.0, 0.0, 0.0, 1.0, false, "")
            }
            return
        }
        val pos = p.currentPosition.coerceAtLeast(0L) / 1000.0
        val dur = if (p.duration == C.TIME_UNSET || p.duration < 0) 0.0 else p.duration / 1000.0
        val buf = p.bufferedPosition.coerceAtLeast(0L) / 1000.0
        val rate = p.playbackParameters.speed.toDouble()
        val hasMedia = p.currentMediaItem != null
        val err = p.playerError?.let { (it.errorCodeName ?: "") + ": " + (it.message ?: "") } ?: ""
        val st = when {
            err.isNotEmpty() -> "error"
            p.playbackState == Player.STATE_ENDED -> "ended"
            p.playbackState == Player.STATE_BUFFERING -> "buffering"
            p.playbackState == Player.STATE_READY -> if (p.isPlaying) "playing" else "paused"
            else -> "idle"
        }
        snapshotJson(st, pos, dur, buf, rate, hasMedia, err)

        if (st != lastState) {
            lastState = st
            when (st) {
                "ended" -> sendEvent(JSONObject().put("type", "ended").toString())
                "error" -> sendEvent(
                    JSONObject().put("type", "error").put("error", err).toString()
                )
                else -> sendEvent(
                    JSONObject()
                        .put("type", "state").put("state", st)
                        .put("position", round2(pos)).put("duration", round2(dur))
                        .put("rate", rate).toString()
                )
            }
            lastPosAt = 0L
        }
        if (st == "playing") {
            val now = SystemClock.elapsedRealtime()
            if (now - lastPosAt >= 450) {
                lastPosAt = now
                sendEvent(
                    JSONObject().put("type", "pos")
                        .put("position", round2(pos)).put("duration", round2(dur)).toString()
                )
            }
        }
    }

    // ── 웹(WebView) → 네이티브 재생 명령 ────────────────────────────────────────

    /**
     * 반드시 ContextCompat.startForegroundService 로 시작한다.
     * 일반 startService 로 띄우면 앱이 백그라운드로 내려가는 순간 Android 8+ 의 백그라운드 실행 제한에 걸려
     * 서비스가 내려가고 앱·재생이 함께 종료된다(v1.0.0 에서 겪은 증상).
     */
    private fun ensureServiceStarted() {
        try {
            ContextCompat.startForegroundService(this, Intent(this, PlaybackService::class.java))
        } catch (_: Throwable) {
            // Android 12+ 백그라운드 시작 제한 등 — 이미 서비스가 떠 있으면 아래 폴링으로 이어진다.
            try {
                startService(Intent(this, PlaybackService::class.java))
            } catch (_: Throwable) {
            }
        }
    }

    private fun withService(retries: Int = 40, cb: (PlaybackService) -> Unit) {
        val svc = PlaybackService.instance
        if (svc != null && svc.player != null) {
            cb(svc)
            return
        }
        if (retries == 40) ensureServiceStarted()
        if (retries <= 0) {
            toast("재생 서비스를 시작하지 못했습니다")
            return
        }
        main.postDelayed({ withService(retries - 1, cb) }, 50)
    }

    /** 첫 재생 때 딱 한 번만 — 화면이 꺼져도 낭독이 유지되도록 배터리 최적화 예외를 안내한다. */
    private fun maybeAskBatteryOptimization() {
        try {
            val pm = getSystemService(Context.POWER_SERVICE) as? PowerManager
            if (pm != null && pm.isIgnoringBatteryOptimizations(packageName)) return
            val prefs = getSharedPreferences("mybible_prefs", MODE_PRIVATE)
            if (prefs.getBoolean("battery_opt_asked", false)) return
            prefs.edit().putBoolean("battery_opt_asked", true).apply()
            AlertDialog.Builder(this)
                .setTitle("백그라운드 낭독 유지")
                .setMessage(
                    "화면을 꺼도 성경 낭독이 끊기지 않게 하려면 배터리 최적화 예외가 필요합니다.\n\n" +
                        "다음 화면에서 '나의성경'을 '제한 없음' 또는 '배터리 사용량 최적화 제외'로 바꿔 주세요."
                )
                .setPositiveButton("설정 열기") { _, _ -> openBatteryOptimizationSettings() }
                .setNegativeButton("나중에", null)
                .show()
        } catch (_: Throwable) {
        }
    }

    private fun openBatteryOptimizationSettings() {
        try {
            startActivity(
                Intent(
                    Settings.ACTION_REQUEST_IGNORE_BATTERY_OPTIMIZATIONS,
                    Uri.parse("package:$packageName")
                )
            )
        } catch (_: Throwable) {
            try {
                startActivity(Intent(Settings.ACTION_IGNORE_BATTERY_OPTIMIZATION_SETTINGS))
            } catch (_: Throwable) {
            }
        }
    }

    private fun startPlayback(
        url: String,
        title: String,
        artist: String,
        album: String,
        rate: Float,
        startSec: Double
    ) {
        if (url.isEmpty()) return
        ensureServiceStarted()
        maybeAskBatteryOptimization()
        withService { svc ->
            val p = svc.player ?: return@withService
            try {
                val meta = MediaMetadata.Builder()
                    .setTitle(title)
                    .setArtist(artist)
                    .setAlbumTitle(album)
                    .setArtworkUri(Uri.parse(ARTWORK_URL))
                    .build()
                val item = MediaItem.Builder()
                    .setUri(url)
                    .setMediaMetadata(meta)
                    .build()
                p.setPlaybackSpeed(rate.coerceIn(0.5f, 3.0f))
                p.setMediaItem(item, (startSec * 1000.0).toLong().coerceAtLeast(0L))
                p.prepare()
                p.playWhenReady = true
            } catch (e: Throwable) {
                toast("재생을 시작하지 못했습니다")
            }
        }
    }

    private fun stopPlayback() {
        try {
            val p = PlaybackService.instance?.player
            p?.stop()
            p?.clearMediaItems()
        } catch (_: Throwable) {
        }
        try {
            stopService(Intent(this, PlaybackService::class.java))
        } catch (_: Throwable) {
        }
    }

    inner class NativeBridge {

        /** AI 음성 장 재생 — 네이티브 ExoPlayer 로 MP3 스트리밍 */
        @JavascriptInterface
        fun playChapter(
            url: String?,
            title: String?,
            artist: String?,
            album: String?,
            rate: Double,
            startSec: Double
        ): String {
            val u = url ?: ""
            val t = title ?: ""
            val a = artist ?: ""
            val al = album ?: ""
            val r = rate.toFloat()
            val sec = startSec
            main.post { startPlayback(u, t, a, al, r, sec) }
            return "ok"
        }

        @JavascriptInterface
        fun pause(): String {
            main.post {
                try {
                    PlaybackService.instance?.player?.pause()
                } catch (_: Throwable) {
                }
            }
            return "ok"
        }

        @JavascriptInterface
        fun resume(): String {
            main.post {
                try {
                    PlaybackService.instance?.player?.play()
                } catch (_: Throwable) {
                }
            }
            return "ok"
        }

        @JavascriptInterface
        fun stop(): String {
            main.post { stopPlayback() }
            return "ok"
        }

        @JavascriptInterface
        fun seekTo(sec: Double): String {
            main.post {
                try {
                    PlaybackService.instance?.player
                        ?.seekTo((sec * 1000.0).toLong().coerceAtLeast(0L))
                } catch (_: Throwable) {
                }
            }
            return "ok"
        }

        @JavascriptInterface
        fun setRate(rate: Double): String {
            main.post {
                try {
                    PlaybackService.instance?.player
                        ?.setPlaybackSpeed(rate.toFloat().coerceIn(0.5f, 3.0f))
                } catch (_: Throwable) {
                }
            }
            return "ok"
        }

        /** 최신 재생 상태 스냅샷(0.3초마다 갱신) — JSON 문자열 */
        @JavascriptInterface
        fun getState(): String = snapshot

        @JavascriptInterface
        fun reload() {
            main.post { webView?.reload() }
        }

        @JavascriptInterface
        fun appVersion(): String = try {
            packageManager.getPackageInfo(packageName, 0).versionName ?: "1.0.0"
        } catch (_: Throwable) {
            "1.0.0"
        }

        @JavascriptInterface
        fun isNative(): Boolean = true
    }

    companion object {
        const val START_URL = "https://dlglehdwn-a11y.github.io/my-bible/"
        const val ARTWORK_URL = "https://dlglehdwn-a11y.github.io/my-bible/icons/icon-512.png"
    }
}
