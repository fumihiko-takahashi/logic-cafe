import { render } from 'preact';
import './styles/tokens.css';
import './styles/global.css';
import { App } from './app/App';

// 確認用アーティファクトでは Google Fonts を使う（vite.config.ts）
if (import.meta.env.MODE !== 'artifact') {
  import('./fonts');
  if (import.meta.env.PROD) import('./app/sw').then((m) => m.startServiceWorker());
}

render(<App />, document.getElementById('app')!);
