// 新しい版を出したとき、ホーム画面のアプリにも確実に届ける。
// 新しい版の準備ができたら、開いた直後か、画面を離れたとき（ほかのアプリに切り替えたときなど）に読み込み直す。
// 遊んでいる最中に急に画面が変わらないようにするため。途中の盤面は保存されているので、読み込み直しても消えない。
import { registerSW } from 'virtual:pwa-register';

const openedAt = Date.now();

export function startServiceWorker(): void {
  let pending = false;
  const updateSW = registerSW({
    immediate: true,
    onNeedRefresh() {
      if (pending) return;
      pending = true;
      if (Date.now() - openedAt < 5000 || document.visibilityState === 'hidden') {
        void updateSW(true);
        return;
      }
      document.addEventListener('visibilitychange', () => {
        if (document.visibilityState === 'hidden') void updateSW(true);
      });
    },
    onRegisteredSW(_url, reg) {
      if (!reg) return;
      // ホーム画面のアプリは開きっぱなしのことが多いので、画面に戻るたびに新しい版を確かめる
      document.addEventListener('visibilitychange', () => {
        if (document.visibilityState === 'visible') void reg.update().catch(() => {});
      });
    },
  });
}
