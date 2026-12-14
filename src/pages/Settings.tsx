import { useState } from 'preact/hooks';
import { getData, replaceData, update, useData } from '../store/store';
import { looksLikeSave, normalize, type Settings as S } from '../store/storage';
import { Back } from '../components/parts';
import { playCup } from '../lib/sound';

function Seg<T extends string | number | boolean>({ value, options, onChange, label }: {
  value: T; options: [T, string][]; onChange: (v: T) => void; label: string;
}) {
  return (
    <span class="seg" role="group" aria-label={label}>
      {options.map(([v, t]) => (
        <button key={String(v)} aria-pressed={value === v} onClick={() => onChange(v)}>{t}</button>
      ))}
    </span>
  );
}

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
      const raw: unknown = JSON.parse(io);
      if (!looksLikeSave(raw)) throw new Error('not a save');
      const next = normalize(raw);
      replaceData(next);
      setMsg(`記録を読み込みました（解いた記録 ${next.solves.length} 件）。`);
    } catch {
      setMsg('読み込めませんでした。書き出したときの文字をそのまま貼り付けてください。');
    }
  };

  return (
    <div class="page">
      <Back>トップに戻る</Back>
      <h1 class="page-title">設定</h1>

      <section class="section">
        <h2>表示</h2>
        <div class="field">
          <span>画面の色</span>
          <Seg value={s.theme} options={[['auto', '端末に合わせる'], ['day', '明るい'], ['night', '暗い']]} onChange={(v) => set({ theme: v })} label="画面の色" />
        </div>
        <div class="field">
          <span>文字の大きさ</span>
          <Seg value={s.fontScale} options={[[1, '標準'], [1.15, '大きめ'], [1.3, 'もっと大きく']]} onChange={(v) => set({ fontScale: v })} label="文字の大きさ" />
        </div>
      </section>

      <section class="section">
        <h2>音</h2>
        <div class="field">
          <span>効果音</span>
          <Seg value={s.sound} options={[[false, '鳴らさない'], [true, '鳴らす']]} onChange={(v) => { set({ sound: v }); if (v) playCup(true); }} label="効果音" />
          <small>問題を解いたときにカップを置く音、旅のノートにカードが加わったときにページをめくる音がします。</small>
        </div>
      </section>

      <section class="section">
        <h2>ナンプレ・見えるビル</h2>
        <div class="field">
          <span>ナンプレ・見えるビルの間違いを知らせる</span>
          <Seg value={s.nanpureMistakeHighlight} options={[[false, '知らせない'], [true, '知らせる']]} onChange={(v) => set({ nanpureMistakeHighlight: v })} label="ナンプレ・見えるビルの間違い" />
          <small>「知らせる」にすると、答えと違う数字に波線が付きます。</small>
        </div>
      </section>

      <section class="section">
        <h2>記録の書き出し・読み込み</h2>
        <div class="field">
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
      </section>
    </div>
  );
}
