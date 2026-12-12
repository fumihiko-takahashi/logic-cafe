/** 0〜9 の数字パッドと「消す」ボタン */
export function DigitPad({ onDigit, onErase, disabled = [] }: { onDigit: (d: number) => void; onErase: () => void; disabled?: number[] }) {
  return (
    <div class="pad">
      <div class="nums" style={{ gridTemplateColumns: 'repeat(5, minmax(0, 1fr))' }}>
        {Array.from({ length: 10 }, (_, d) => (
          <button key={d} onClick={() => onDigit(d)} disabled={disabled.includes(d)} aria-label={`${d} を入れる`}>
            {d}
          </button>
        ))}
      </div>
      <div class="tools" style={{ gridTemplateColumns: '1fr' }}>
        <button onClick={onErase}>消す</button>
      </div>
    </div>
  );
}
