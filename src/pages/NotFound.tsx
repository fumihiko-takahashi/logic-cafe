import { Back } from '../components/parts';
import { link } from '../app/router';

export function NotFound() {
  return (
    <div class="page">
      <Back>トップに戻る</Back>
      <h1 class="page-title">お探しのページは見つかりませんでした</h1>
      <p class="lead">ページの場所が変わったのかもしれません。トップからもう一度お選びください。</p>
      <a class="btn" href={link('')}>トップに戻る</a>
    </div>
  );
}
