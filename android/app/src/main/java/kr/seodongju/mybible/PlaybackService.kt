package kr.seodongju.mybible

import android.app.PendingIntent
import android.content.Intent
import androidx.annotation.OptIn
import androidx.media3.common.AudioAttributes
import androidx.media3.common.C
import androidx.media3.common.Player
import androidx.media3.common.util.UnstableApi
import androidx.media3.exoplayer.ExoPlayer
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
 */
@OptIn(UnstableApi::class)
class PlaybackService : MediaSessionService() {

    private var exoPlayer: ExoPlayer? = null
    private var mediaSession: MediaSession? = null

    /** MainActivity 가 브리지에서 사용하는 플레이어 */
    val player: ExoPlayer? get() = exoPlayer

    override fun onCreate() {
        super.onCreate()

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

    /** 최근 앱 목록에서 앱을 지웠을 때 — 재생 중이면 계속 듣게 두고, 멈춰 있으면 서비스를 내린다 */
    override fun onTaskRemoved(rootIntent: Intent?) {
        val p = exoPlayer
        if (p == null || !p.playWhenReady || p.currentMediaItem == null || p.playbackState == Player.STATE_ENDED) {
            stopSelf()
        }
    }

    override fun onDestroy() {
        mediaSession?.release()
        mediaSession = null
        exoPlayer?.release()
        exoPlayer = null
        if (instance === this) instance = null
        super.onDestroy()
    }

    companion object {
        @Volatile
        var instance: PlaybackService? = null
    }
}
