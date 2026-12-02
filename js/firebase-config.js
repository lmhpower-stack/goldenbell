/* =========================================================
   Firebase 연결 설정
   주류마블에서 쓰는 firebaseConfig를 그대로 복사해 붙여 넣으세요.
   (Firebase 콘솔 → 프로젝트 설정 → 내 앱 → SDK 설정 및 구성)
   ========================================================= */
window.FIREBASE_CONFIG = {
  apiKey: 'YOUR_API_KEY',
  authDomain: 'YOUR_PROJECT.firebaseapp.com',
  databaseURL: 'https://YOUR_PROJECT-default-rtdb.firebaseio.com',
  projectId: 'YOUR_PROJECT',
  storageBucket: 'YOUR_PROJECT.appspot.com',
  messagingSenderId: '000000000000',
  appId: '1:000000000000:web:0000000000000000'
};

/* 같은 Realtime DB를 주류마블과 함께 써도 섞이지 않도록
   골든벨 데이터는 이 경로 아래에만 저장합니다. */
window.GB_ROOT = 'goldenbell';
