import { useEffect } from 'preact/hooks';
import { link, useRoute } from './router';
import { useData } from '../store/store';
import { CupLogo, InfoIcon, SettingsIcon } from '../components/icons';
import { Home } from '../pages/Home';
import { Menu } from '../pages/Menu';
import { Play } from '../pages/Play';
import { Stamps } from '../pages/Stamps';
import { Settings } from '../pages/Settings';
import { About } from '../pages/About';
import { NotFound } from '../pages/NotFound';
import { dailyPuzzleId } from '../puzzles/registry';
import { todayString } from '../lib/date';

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
    case 'daily': page = <Play key="daily" id={dailyPuzzleId(todayString())} daily />; break;
    case 'stamps': page = <Stamps />; break;
    case 'settings': page = <Settings />; break;
    case 'about': page = <About />; break;
    default: page = <NotFound />;
  }

  return (
    <>
      <header class="top">
        <a class="brand" href={link()} aria-label="Logic Cafe 店内へ">
          <CupLogo />
          <span>Logic Cafe</span>
        </a>
        <nav>
          <a class="icon-btn" href={link('about')} aria-label="お店について"><InfoIcon /></a>
          <a class="icon-btn" href={link('settings')} aria-label="お好みで（設定）"><SettingsIcon /></a>
        </nav>
      </header>
      <main>{page}</main>
    </>
  );
}
