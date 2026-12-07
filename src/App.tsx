import { useEffect, useState } from 'react';
import type { HealthStatus } from '../shared/contracts.js';
import { InformePanel } from './components/InformePanel.js';
import { InventarioForm } from './components/InventarioForm.js';
import { Layout, type ActiveTab } from './components/Layout.js';
import { MovimientoForm } from './components/MovimientoForm.js';
import { makeApi } from './services/makeApi.js';

export function App() {
  const [activeTab, setActiveTab] = useState<ActiveTab>('informe');
  const [health, setHealth] = useState<HealthStatus | null>(null);
  const [healthError, setHealthError] = useState(false);

  useEffect(() => {
    let active = true;
    makeApi
      .getHealth()
      .then((data) => {
        if (!active) return;
        setHealth(data);
        setHealthError(false);
      })
      .catch(() => {
        if (!active) return;
        setHealthError(true);
      });

    return () => {
      active = false;
    };
  }, []);

  const makeConfigured = health ? health.makeConfigured : null;

  return (
    <Layout
      activeTab={activeTab}
      onSelectTab={setActiveTab}
      health={health}
      healthError={healthError}
    >
      {activeTab === 'informe' && <InformePanel makeConfigured={makeConfigured} />}
      {activeTab === 'inventario' && <InventarioForm makeConfigured={makeConfigured} />}
      {activeTab === 'movimiento' && <MovimientoForm makeConfigured={makeConfigured} />}
    </Layout>
  );
}

export default App;
