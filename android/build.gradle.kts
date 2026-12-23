// 나의성경 안드로이드 앱 (Media3 ExoPlayer + MediaSessionService)
// - 웹 화면(https://dlglehdwn-a11y.github.io/my-bible/)은 WebView 로 띄우고,
//   AI 음성(MP3) 재생만 네이티브 ExoPlayer 로 처리한다.
plugins {
    id("com.android.application") version "8.7.3" apply false
    id("org.jetbrains.kotlin.android") version "2.0.21" apply false
}
