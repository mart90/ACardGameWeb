import { useEffect, useState } from 'react';
import styles from './App.module.css';
import { useGame } from './game/store';
import { Gallery } from './pages/Gallery';
import { Play } from './pages/Play';

type Route = 'play' | 'gallery';

function routeFromHash(): Route {
  return window.location.hash === '#/gallery' ? 'gallery' : 'play';
}

/** Minimal hash routing; a router library can come in when there are more pages. */
function useRoute(): Route {
  const [route, setRoute] = useState(routeFromHash);
  useEffect(() => {
    const onChange = () => setRoute(routeFromHash());
    window.addEventListener('hashchange', onChange);
    return () => window.removeEventListener('hashchange', onChange);
  }, []);
  return route;
}

export function App() {
  const route = useRoute();
  // The game screen uses the whole window; its toolbar has an Exit button.
  const inGame = useGame((s) => s.client !== null) && route === 'play';
  return (
    <div className={styles.app}>
      {!inGame && (
        <header className={styles.header}>
          <span className={styles.logo}>Working title</span>
          <nav className={styles.nav} aria-label="Main">
            <a href="#/play" aria-current={route === 'play' ? 'page' : undefined}>
              Play
            </a>
            <a href="#/gallery" aria-current={route === 'gallery' ? 'page' : undefined}>
              Cards
            </a>
          </nav>
        </header>
      )}
      {route === 'gallery' ? <Gallery /> : <Play />}
    </div>
  );
}
