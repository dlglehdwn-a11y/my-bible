package kr.seodongju.mybible

import android.app.Notification
import android.app.NotificationChannel
import android.app.NotificationManager
import android.app.PendingIntent
import android.content.Intent
import android.content.pm.ServiceInfo
import android.os.Build
import androidx.annotation.OptIn
import androidx.media3.common.AudioAttributes
import androidx.media3.common.C
import androidx.media3.common.Player
import androidx.media3.common.util.UnstableApi
import androidx.media3.exoplayer.ExoPlayer
import androidx.media3.session.DefaultMediaNotificationProvider
import androidx.media3.session.MediaSession
import androidx.media3.session.MediaSessionService

/**
 * 나의성경 — AI 음성 낭독 재생 서비스.
 *
 * Media3 MediaSessionService + ExoPlayer 로 MP3 를 재생한다.
 *  · 포그라운드 서비스(mediaPlayback) + 미디어 알림 + 잠금 화면/블루투스 컨트롤(MediaSession)
 *  · 오디오 포커스(handleAudioFocus=true) — 통화·내비 안내·다른 앱 재생 시 자동 일시정지/복귀
 *  · 헤드폰이 뽑히면 일시정지(setHandleAudioBecomingNoisy=true)
 *  · 화면이 꺼져도 CPU·Wi-Fi 를 잡아 끊김 없이 스트리밍(setWakeMode(C.WAKE_MODE_NETWORK))
 *  · 음성 콘텐츠(AUDIO_CONTENT_TYPE_SPEECH)
 *
 * v1.0.1 수정(백그라운드에서 앱이 통째로 종료되던 문제):
 *  1. 알림 채널(mybible_playback, "성경 낭독 재생")을 서비스가 직접 만든다.
 *  2. onStartCommand() 에서 즉시 startForeground(mediaPlayback) 로 승격한다 —
 *     startForegroundService() 로 불린 서비스가 5초 안에 포그라운드가 되지 않으면 시스템이 앱을 죽인다.
 *     (Media3 의 MediaSessionService.onStartCommand 는 startForeground 를 부르지 않는다.)
 *  3. Media3 기본 미디어 알림 공급자(DefaultMediaNotificationProvider)를 우리 채널에 연결한다.
 *  4. onDestroy() 에서 stopForeground(STOP_FOREGROUND_REMOVE) + MediaSession/ExoPlayer 해제.
 */
@OptIn(UnstableApi::class)
class PlaybackService : MediaSessionService() {

    private var exoPlayer: ExoPlayer? = null
    private var mediaSession: MediaSession? = null

    /** MainActivity 가 브리지에서 사용하는 플레이어 */
    val player: ExoPlayer? get() = exoPlayer

    override fun onCreate() {
        super.onCreate()

        createNotificationChannel()

        // Media3 의 미디어 알림(재생/일시정지/이동, 잠금화면·블루투스 컨트롤)을 우리 채널에 연결.
        // 알림 ID 는 DefaultMediaNotificationProvider.DEFAULT_NOTIFICATION_ID(1001) 와 같은 NOTIFICATION_ID 를 쓴다.
        setMediaNotificationProvider(
            DefaultMediaNotificationProvider.Builder(this)
                .setChannelId(CHANNEL_ID)
                .setChannelName(R.string.playback_channel_name)
                .build()
        )

        val attrs = AudioAttributes.Builder()
            .setUsage(C.USAGE_MEDIA)
            .setContentType(C.AUDIO_CONTENT_TYPE_SPEECH)
            .build()

        val p = ExoPlayer.Builder(this)
            .setAudioAttributes(attrs, /* handleAudioFocus = */ true)
            .setHandleAudioBecomingNoisy(true)
            .setWakeMode(C.WAKE_MODE_NETWORK)
            .setSeekBackIncrementMs(15_000L)
            .setSeekForwardIncrementMs(15_000L)
            .build()
        exoPlayer = p

        val openApp = PendingIntent.getActivity(
            this,
            0,
            Intent(this, MainActivity::class.java).addFlags(
                Intent.FLAG_ACTIVITY_SINGLE_TOP or Intent.FLAG_ACTIVITY_CLEAR_TOP
            ),
            PendingIntent.FLAG_UPDATE_CURRENT or PendingIntent.FLAG_IMMUTABLE
        )

        mediaSession = MediaSession.Builder(this, p)
            .setId("mybible")
            .setSessionActivity(openApp)
            .build()

        instance = this
    }

    override fun onGetSession(controllerInfo: MediaSession.ControllerInfo): MediaSession? = mediaSession

    override fun onStartCommand(intent: Intent?, flags: Int, startId: Int): Int {
        super.onStartCommand(intent, flags, startId)

        val p = exoPlayer
        val active = p != null &&
            p.currentMediaItem != null &&
            p.playWhenReady &&
            (p.playbackState == Player.STATE_BUFFERING || p.playbackState == Player.STATE_READY)

        if (intent == null && !active) {
            // 시스템이 START_STICKY 로 프로세스를 다시 띄운 경우(재생 중이 아님) — 빈 알림을 남기지 않고 내린다.
            stopSelf()
            return START_STICKY
        }

        // startForegroundService() 로 불렸는데 5초 안에 startForeground() 를 하지 않으면
        // Android 가 ForegroundServiceDidNotStartInTimeException 으로 앱을 죽인다.
        // Media3 가 미디어 알림으로 승격(isPlaybackOngoing)하기 전까지는 우리가 먼저 포그라운드로 올려 둔다.
        if (!isPlaybackOngoing()) {
            ensureForeground()
        }
        return START_STICKY
    }

    /** 최근 앱 목록에서 앱을 지웠을 때 — 재생 중이면 계속 듣게 두고, 멈춰 있으면 서비스를 내린다 */
    override fun onTaskRemoved(rootIntent: Intent?) {
        val p = exoPlayer
        val playing = p != null &&
            p.playWhenReady &&
            p.currentMediaItem != null &&
            (p.playbackState == Player.STATE_BUFFERING || p.playbackState == Player.STATE_READY)
        if (!playing) {
            stopSelf()
        }
    }

    override fun onDestroy() {
        try {
            stopForeground(STOP_FOREGROUND_REMOVE)
        } catch (_: Throwable) {
        }
        mediaSession?.release()
        mediaSession = null
        exoPlayer?.release()
        exoPlayer = null
        if (instance === this) instance = null
        super.onDestroy()
    }

    private fun createNotificationChannel() {
        val nm = getSystemService(NotificationManager::class.java) ?: return
        if (nm.getNotificationChannel(CHANNEL_ID) != null) return
        val ch = NotificationChannel(
            CHANNEL_ID,
            getString(R.string.playback_channel_name),
            NotificationManager.IMPORTANCE_LOW
        )
        ch.description = getString(R.string.playback_channel_desc)
        ch.setSound(null, null)
        ch.enableVibration(false)
        ch.enableLights(false)
        ch.setShowBadge(false)
        ch.lockscreenVisibility = Notification.VISIBILITY_PUBLIC
        nm.createNotificationChannel(ch)
    }

    /**
     * startForegroundService() 직후 5초 제한을 넘기지 않도록 즉시 포그라운드를 잡는다.
     * Media3 의 미디어 알림이 올라오면 같은 ID(1001)로 그 알림이 이 자리를 대신한다.
     */
    private fun ensureForeground() {
        try {
            val n = buildPlaceholderNotification()
            if (Build.VERSION.SDK_INT >= Build.VERSION_CODES.Q) {
                startForeground(NOTIFICATION_ID, n, ServiceInfo.FOREGROUND_SERVICE_TYPE_MEDIA_PLAYBACK)
            } else {
                startForeground(NOTIFICATION_ID, n)
            }
        } catch (_: Throwable) {
            // 백그라운드 시작 제한 등으로 승격이 막혀도 재생 준비는 계속한다.
        }
    }

    private fun buildPlaceholderNotification(): Notification {
        val openApp = PendingIntent.getActivity(
            this,
            0,
            Intent(this, MainActivity::class.java).addFlags(
                Intent.FLAG_ACTIVITY_SINGLE_TOP or Intent.FLAG_ACTIVITY_CLEAR_TOP
            ),
            PendingIntent.FLAG_UPDATE_CURRENT or PendingIntent.FLAG_IMMUTABLE
        )
        val meta = exoPlayer?.currentMediaItem?.mediaMetadata
        val title = meta?.title?.toString()?.takeIf { it.isNotBlank() } ?: getString(R.string.app_name)
        val text = meta?.artist?.toString()?.takeIf { it.isNotBlank() }
            ?: getString(R.string.playback_channel_name)

        val b = Notification.Builder(this, CHANNEL_ID)
            .setSmallIcon(android.R.drawable.ic_media_play)
            .setContentTitle(title)
            .setContentText(text)
            .setContentIntent(openApp)
            .setOngoing(true)
            .setOnlyAlertOnce(true)
            .setShowWhen(false)
            .setCategory(Notification.CATEGORY_TRANSPORT)
            .setVisibility(Notification.VISIBILITY_PUBLIC)
        if (Build.VERSION.SDK_INT >= Build.VERSION_CODES.S) {
            b.setForegroundServiceBehavior(Notification.FOREGROUND_SERVICE_IMMEDIATE)
        }
        return b.build()
    }

    companion object {
        const val CHANNEL_ID = "mybible_playback"

        /** DefaultMediaNotificationProvider.DEFAULT_NOTIFICATION_ID 와 같은 값 */
        const val NOTIFICATION_ID = 1001

        @Volatile
        var instance: PlaybackService? = null
    }
}
