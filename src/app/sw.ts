// 新しい版を出したとき、ホーム画面のアプリにも確実に届ける。
// - 開いてからまだ画面に触っていなければ、新しい版の準備ができた時点ですぐ読み込み直す。
//   リロードや開き直しの直後はこれに当たるので、「リロードすれば新しい版になる」。
// - 遊んでいる最中に準備ができたときは、急に画面が変わらないよう、ほかのアプリなどから
//   戻ってきたときに読み込み直す。途中の盤面は保存されているので、読み込み直しても消えない。
// 画面が隠れた瞬間（リロードや閉じる途中）には切り替えない。読み込み中の古いページと
// 新しい版の保存データが食い違って、画面が壊れることがあるため。
import { registerSW } from 'virtual:pwa-register';

let touched = false;
const markTouched = () => { touched = true; };
addEventListener('pointerdown', markTouched, { once: true, capture: true });
addEventListener('keydown', markTouched, { once: true, capture: true });

export function startServiceWorker(): void {
  let pending = false;
  let wasHidden = false;
  const updateSW = registerSW({
    immediate: true,
    onNeedRefresh() {
      if (pending) return;
      pending = true;
      if (!touched) void updateSW(true);
    },
    onRegisteredSW(_url, reg) {
      if (!reg) return;
      document.addEventListener('visibilitychange', () => {
        if (document.visibilityState === 'hidden') { wasHidden = true; return; }
        if (!wasHidden) return;
        wasHidden = false;
        // 戻ってきたとき：準備済みの新しい版があれば切り替え、なければ新しい版を確かめる
        // （ホーム画面のアプリは開きっぱなしのことが多いため）
        if (pending) void updateSW(true);
        else void reg.update().catch(() => {});
      });
    },
  });
}
