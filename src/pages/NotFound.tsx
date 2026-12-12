import { Back } from '../components/parts';

export function NotFound() {
  return (
    <div class="page">
      <Back>店内に戻る</Back>
      <h1 class="page-title">お探しのページは見つかりませんでした</h1>
      <p class="lead">メニューが変わったのかもしれません。店内からもう一度お選びください。</p>
    </div>
  );
}
