import { useEffect, useState } from 'preact/hooks';
import type { ComponentType } from 'preact';
import { link, useRoute } from './router';
import { useData } from '../store/store';
import { BookIcon, InfoIcon, SettingsIcon } from '../components/icons';
import { PostmarkLogo } from '../components/Postmark';
import { Home } from '../pages/Home';
import { Menu } from '../pages/Menu';
import { Play } from '../pages/Play';
import { Stamps } from '../pages/Stamps';
import { Settings } from '../pages/Settings';
import { About } from '../pages/About';
import { NotFound } from '../pages/NotFound';
import { dailyPuzzleId } from '../puzzles/registry';
import { todayString } from '../lib/date';

// 図鑑はイラストと地図が大きいので、開いたときに読み込む
function lazyPage<P extends object>(load: () => Promise<{ default: ComponentType<P> }>) {
  let Loaded: ComponentType<P> | null = null;
  let pending: Promise<void> | null = null;
  return function Lazy(props: P) {
    const [failed, setFailed] = useState(false);
    const [, setReady] = useState(false);
    useEffect(() => {
      if (Loaded) return;
      let alive = true;
      pending ??= load().then((m) => void (Loaded = m.default));
      pending.then(
        () => alive && setReady(true),
        () => {
          pending = null; // 次に開いたときにもう一度読み込む
          if (alive) setFailed(true);
        },
      );
      return () => void (alive = false);
    }, []);
    if (Loaded) return <Loaded {...props} />;
    return (
      <div class="page">
        <p class="lead">{failed ? '読み込めませんでした。通信できる状態で、もう一度開いてください。' : '読み込んでいます…'}</p>
      </div>
    );
  };
}
const Zukan = lazyPage(() => import('../pages/zukan/Zukan'));

export function App() {
  const route = useRoute();
  const { settings } = useData();

  useEffect(() => {
    const root = document.documentElement;
    if (settings.theme === 'auto') delete root.dataset.theme;
    else root.dataset.theme = settings.theme;
    root.style.setProperty('--scale', String(settings.fontScale));
  }, [settings.theme, settings.fontScale]);

  let page;
  switch (route.name) {
    case 'home': page = <Home />; break;
    case 'menu': page = <Menu genre={route.genre} />; break;
    case 'play': page = <Play key={route.id} id={route.id} />; break;
    case 'daily': {
      const id = dailyPuzzleId(todayString());
      page = <Play key={`daily:${id}`} id={id} daily />; // 日付が変わったら新しい問題として開き直す
      break;
    }
    case 'stamps': page = <Stamps />; break;
    case 'settings': page = <Settings />; break;
    case 'about': page = <About />; break;
    case 'zukan': page = <Zukan key={route.view + (route.id ?? '')} view={route.view} id={route.id} />; break;
    default: page = <NotFound />;
  }

  return (
    <div class={`shell route-${route.name}${route.name === 'home' ? ' wide' : ''}`}>
      <header class="top">
        <a class="brand" href={link()}>
          <PostmarkLogo />
          <span>
            Logic Cafe <span class="brand-sub">Travel</span>
            <span class="sr-only">（トップへ）</span>
          </span>
        </a>
        <nav>
          <a class="icon-btn" href={link('zukan')} aria-label="旅のノート"><BookIcon /></a>
          <a class="icon-btn" href={link('about')} aria-label="遊び方"><InfoIcon /></a>
          <a class="icon-btn" href={link('settings')} aria-label="設定"><SettingsIcon /></a>
        </nav>
      </header>
      <main>{page}</main>
    </div>
  );
}
