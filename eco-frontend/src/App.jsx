import { useState } from 'react';
import Header from './components/Header';
import ResourcePage from './pages/ResourcePage';
import StationPage from './pages/StationPage';
import BurdenPage from './pages/BurdenPage';
import { resources } from './config/resources';

// вкладки ЛР2 (ресурси) + сторінки ЛР3
const tabs = [
  ...Object.values(resources).map((r) => ({ key: r.key, title: r.title })),
  { key: 'station', title: 'Станція (річні показники)' },
  { key: 'burden', title: 'Тягар хвороб (В2)' },
];

export default function App() {
  const [tab, setTab] = useState('air');

  return (
    <div className="app">
      <Header />
      <nav className="tabs">
        {tabs.map((t) => (
          <button key={t.key} className={tab === t.key ? 'tab active' : 'tab'} onClick={() => setTab(t.key)}>
            {t.title}
          </button>
        ))}
      </nav>
      <main>
        {/* key скидає стан сторінки при перемиканні вкладки */}
        {resources[tab] && <ResourcePage key={tab} resource={resources[tab]} />}
        {tab === 'station' && <StationPage />}
        {tab === 'burden' && <BurdenPage />}
      </main>
    </div>
  );
}
