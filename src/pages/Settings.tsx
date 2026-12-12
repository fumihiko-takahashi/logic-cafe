import { useState } from 'preact/hooks';
import { getData, replaceData, update, useData } from '../store/store';
import { normalize, type Settings as S } from '../store/storage';
import { Back } from '../components/parts';

export function Settings() {
  const d = useData();
  const s = d.settings;
  const set = (patch: Partial<S>) => update((x) => ({ ...x, settings: { ...x.settings, ...patch } }));
  const [io, setIo] = useState('');
  const [msg, setMsg] = useState('');

  const exportData = async () => {
    const text = JSON.stringify(getData());
    setIo(text);
    try {
      await navigator.clipboard.writeText(text);
      setMsg('記録をコピーしました。メモなどに貼り付けて保管してください。');
    } catch {
      setMsg('下の欄の文字をすべて選んでコピーしてください。');
    }
  };

  const importData = () => {
    try {
      const next = normalize(JSON.parse(io));
      replaceData(next);
      setMsg(`記録を読み込みました（解いた記録 ${next.solves.length} 件）。`);
    } catch {
      setMsg('読み込めませんでした。書き出したときの文字をそのまま貼り付けてください。');
    }
  };

  const seg = <T extends string | number | boolean>(value: T, options: [T, string][], on: (v: T) => void, label: string) => (
    <span class="seg" role="group" aria-label={label}>
      {options.map(([v, t]) => (
        <button key={String(v)} aria-pressed={value === v} onClick={() => on(v)}>{t}</button>
      ))}
    </span>
  );

  return (
    <div class="page">
      <Back>店内に戻る</Back>
      <h1 class="page-title">お好みで</h1>

      <div class="field">
        <span>店内の明るさ</span>
        {seg(s.theme, [['auto', '端末に合わせる'], ['day', '昼'], ['night', '夜']], (v) => set({ theme: v }), '店内の明るさ')}
      </div>

      <div class="field">
        <span>文字の大きさ</span>
        {seg(s.fontScale, [[1, '標準'], [1.15, '大きめ'], [1.3, 'もっと大きく']], (v) => set({ fontScale: v }), '文字の大きさ')}
      </div>

      <div class="field">
        <span>ナンプレの間違いを知らせる</span>
        {seg(s.nanpureMistakeHighlight, [[false, '知らせない'], [true, '知らせる']], (v) => set({ nanpureMistakeHighlight: v }), 'ナンプレの間違い')}
        <small>「知らせる」にすると、答えと違う数字に波線が付きます。</small>
      </div>

      <div class="field">
        <span>記録の書き出し・読み込み</span>
        <small>記録はこの端末のブラウザの中だけに保存されています。機種変更のときは、書き出した文字を新しい端末で読み込んでください。</small>
        <div class="row">
          <button class="btn ghost" onClick={exportData}>書き出す</button>
          <button class="btn ghost" disabled={!io.trim()} onClick={importData}>読み込む</button>
        </div>
        <textarea
          value={io}
          onInput={(e) => setIo((e.target as HTMLTextAreaElement).value)}
          aria-label="記録の文字"
          placeholder="読み込むときは、書き出した文字をここに貼り付けます"
        />
        {msg && <small role="status">{msg}</small>}
      </div>
    </div>
  );
}
