import { render } from 'preact';
import '@fontsource/zen-old-mincho/700.css';
import '@fontsource/zen-kaku-gothic-new/400.css';
import '@fontsource/zen-kaku-gothic-new/500.css';
import './styles/tokens.css';
import './styles/global.css';
import { App } from './app/App';

render(<App />, document.getElementById('app')!);
