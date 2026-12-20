/* 나의성경 — 공개 설정 (v3)
 * 로그인도 비밀번호도 없다. 앱을 처음 열면 함께 배포된 성경 6종(드라이브 역본 5종 + 내장 개역한글)과
 * 원어사전 전체를 자동으로 받아 이 기기(IndexedDB + Cache Storage)에 저장한다.
 * 여기에는 비밀값이 없다 — 파일 ID도, 키도, 구글 클라이언트도 두지 않는다.
 */
window.MY_BIBLE_CONF = {
  // 자동 저장 순서 — gkj(개역개정)를 가장 먼저 받아 본문이 바로 뜨게 한다
  VERSIONS: [
    { key: 'gkj',    label: '개역개정',     file: 'gkj.json' },
    { key: 'rnksv',  label: '표준새번역',   file: 'rnksv.json' },
    { key: 'modern', label: '현대어성경',   file: 'modern.json' },
    { key: 'klb',    label: '현대인의성경', file: 'klb.json' },
    { key: 'kb',     label: '우리말성경',   file: 'kb.json' }
  ]
};
