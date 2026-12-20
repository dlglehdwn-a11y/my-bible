/* 나의성경 — 공개 설정
 * 여기에는 비밀값을 두지 않는다. API 키·드라이브 파일 ID는 모두
 * 동주 님 구글 계정으로 로그인한 뒤 드라이브 API로만 주고받는다.
 * geumcheon-seojae(교회 사역 서재)와 같은 OAuth 클라이언트·허용 계정·드라이브 읽기 전용 범위를 쓴다.
 */
window.SEOJAE_CONF = {
  // Google OAuth 2.0 웹 클라이언트 (승인된 JavaScript 원본: https://dlglehdwn-a11y.github.io)
  CLIENT_ID: '860773251463-ts337uovp9qk4de5b0rtppgt0qrv6vja.apps.googleusercontent.com',

  // 접근을 허용하는 구글 계정. 이 목록에 없는 계정은 로그인해도 열리지 않는다.
  ALLOWED_EMAILS: ['dlglehdwn@gmail.com'],

  // 드라이브 읽기 하나만 요청한다(로그인 계정 확인도 드라이브 about API로 한다)
  SCOPES: 'https://www.googleapis.com/auth/drive.readonly',

  // 드라이브에서 이름으로 찾을 파일 (ID를 코드에 적지 않는다)
  FILES: {
    settings: '사역서재_설정.json',   // 동주 님 드라이브 비공개 파일 — 역본 파일 ID가 들어 있다
    bibleKrv: '개역개정.json',      // 개역개정(비공개 — 설정의 bibleKrvId 또는 이름으로 찾는다)
    bibleModern: '현대어성경.json',   // 현대어성경(비공개 — 설정의 bibleModernId 또는 이름으로 찾는다)
    bibleRnksv: '표준새번역.json',    // 표준새번역(비공개 — 설정의 bibleRnksvId 또는 이름으로 찾는다)
    bibleKlb: '현대인의성경.json',   // 현대인의성경 KLB(비공개 — 설정의 bibleKlbId 또는 이름으로 찾는다)
    bibleKb: '우리말성경.json'       // 우리말성경 KB(비공개 — 설정의 bibleKbId 또는 이름으로 찾는다)
  }
};
