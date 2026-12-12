import { Back } from '../components/parts';

export function About() {
  return (
    <div class="page">
      <Back>店内に戻る</Back>
      <h1 class="page-title">お店について</h1>
      <p class="lead">一杯のコーヒーと、ひとつの謎を。</p>

      <section class="section">
        <h2>遊び方</h2>
        <p>
          メニューからお好みのパズルを選んでください。焙煎度は難しさの目安で、ライト・ミディアム・ダークの順に手ごわくなります。
          時間は計りません。途中でやめても、続きはいつでも再開できます。
        </p>
      </section>

      <section class="section">
        <h2>本日のおすすめの問題</h2>
        <p>毎日ひとつ、その日の問題をお出しします。どなたにも同じ問題が届きます。週のはじめは軽めに、週末はしっかりめに。</p>
      </section>

      <section class="section">
        <h2>スタンプカード</h2>
        <p>
          はじめて解いた問題ごとにスタンプを押します。ヒントを使っても同じように押されます。
          休んでもスタンプは消えません。
        </p>
      </section>

      <section class="section">
        <h2>記録について</h2>
        <p>
          記録はお使いの端末のブラウザの中だけに保存され、外へ送られることはありません。
          ブラウザのデータを消すと記録も消えるため、「お好みで」から書き出しておくと安心です。
        </p>
      </section>

      <p class="foot">ナンプレの問題は、その場で自動で作っています。推理パズルはすべてオリジナルです。</p>
    </div>
  );
}
