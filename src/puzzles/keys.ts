/**
 * キー操作を盤面に渡してよいか。入力欄・メモ帳・確認ダイアログの中で押されたキーは、
 * そちらの操作なので盤面では受けない（Esc でダイアログを閉じたら選択まで消えた、を防ぐ）
 */
export function keyIsForBoard(e: KeyboardEvent): boolean {
  const t = e.target as HTMLElement | null;
  return !t?.closest?.('input, textarea, select, [contenteditable="true"], .memo-pad, [role="alertdialog"]');
}
