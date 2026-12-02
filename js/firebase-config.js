/* =========================================================
   Firebase 연결 설정
   주류마블에서 쓰는 firebaseConfig를 그대로 복사해 붙여 넣으세요.
   (Firebase 콘솔 → 프로젝트 설정 → 내 앱 → SDK 설정 및 구성)
   ========================================================= */
window.FIREBASE_CONFIG = {
  apiKey: 'AIzaSyCCFZ3BzVN1Q2gAzu-XJrbe_D68lofEBtk',
  authDomain: 'goldenbell-d994a.firebaseapp.com',
  databaseURL: 'https://goldenbell-d994a-default-rtdb.asia-southeast1.firebasedatabase.app',
  projectId: 'goldenbell-d994a',
  storageBucket: 'goldenbell-d994a.firebasestorage.app',
  messagingSenderId: '797292203099',
  appId: '1:797292203099:web:7e96458df071b3ef80837e'
};

/* 같은 Realtime DB를 주류마블과 함께 써도 섞이지 않도록
   골든벨 데이터는 이 경로 아래에만 저장합니다. */
window.GB_ROOT = 'goldenbell';
