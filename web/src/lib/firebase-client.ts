/**
 * Firebase phía trình duyệt — chỉ để đăng nhập Google.
 *
 * Cấu hình web công khai của dự án `meup-bf64f`, chép từ
 * `hddhistory-admin/src/config/firebase.js` (cùng dự án app dùng, nên API xác
 * minh được ID token). Tải SDK lười để trang không phải gánh nó khi chưa bấm.
 */
const firebaseConfig = {
  apiKey: 'AIzaSyBK3kuHma1itO0XGdh5Lovi-Rd4bzQuB-I',
  authDomain: 'meup-bf64f.firebaseapp.com',
  projectId: 'meup-bf64f',
  storageBucket: 'meup-bf64f.firebasestorage.app',
  messagingSenderId: '116378588635',
  appId: '1:116378588635:web:26c74d2a4afadbdcde43fe',
};

/**
 * Mở popup Google, trả về Firebase ID token. Người dùng tự đóng popup thì trả
 * về null (không phải lỗi).
 */
export async function signInWithGooglePopup(): Promise<string | null> {
  const [{ getApps, initializeApp }, auth] = await Promise.all([
    import('firebase/app'),
    import('firebase/auth'),
  ]);
  const app = getApps()[0] ?? initializeApp(firebaseConfig);
  const firebaseAuth = auth.getAuth(app);
  const provider = new auth.GoogleAuthProvider();
  provider.setCustomParameters({ prompt: 'select_account' });
  try {
    const credential = await auth.signInWithPopup(firebaseAuth, provider);
    const idToken = await credential.user.getIdToken();
    // Phiên Firebase trong trình duyệt không cần giữ: phiên thật là cookie.
    await auth.signOut(firebaseAuth).catch(() => undefined);
    return idToken;
  } catch (error) {
    const code = (error as { code?: string }).code ?? '';
    if (
      code === 'auth/popup-closed-by-user' ||
      code === 'auth/cancelled-popup-request'
    ) {
      return null;
    }
    if (code === 'auth/popup-blocked') {
      throw new Error('Trình duyệt đã chặn cửa sổ đăng nhập. Cho phép popup rồi thử lại.');
    }
    if (code === 'auth/unauthorized-domain') {
      throw new Error('Tên miền này chưa được phép đăng nhập bằng Google.');
    }
    throw new Error('Đăng nhập bằng Google không thành công. Thử lại.');
  }
}
