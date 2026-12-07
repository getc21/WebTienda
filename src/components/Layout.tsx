import { useState, type ReactNode } from 'react';
import {
  ArrowLeftRight,
  ChevronDown,
  ChevronUp,
  FileBarChart2,
  Layers,
  PackagePlus,
} from 'lucide-react';
import type { HealthStatus } from '../../shared/contracts.js';

export type ActiveTab = 'informe' | 'inventario' | 'movimiento';

interface LayoutProps {
  activeTab: ActiveTab;
  onSelectTab: (tab: ActiveTab) => void;
  health: HealthStatus | null;
  healthError: boolean;
  children: ReactNode;
}

const NAV_ITEMS: Array<{ id: ActiveTab; label: string; icon: typeof FileBarChart2 }> = [
  { id: 'informe', label: 'Informe general', icon: FileBarChart2 },
  { id: 'inventario', label: 'Registrar inventario', icon: PackagePlus },
  { id: 'movimiento', label: 'Registrar movimiento', icon: ArrowLeftRight },
];

export function Layout({
  activeTab,
  onSelectTab,
  health,
  healthError,
  children,
}: LayoutProps) {
  const [showPending, setShowPending] = useState(false);

  const statusClass = healthError
    ? 'is-offline'
    : health?.makeConfigured
      ? 'is-ready'
      : 'is-pending';

  const statusLabel = healthError
    ? 'Servidor proxy sin conexión'
    : health?.makeConfigured
      ? 'Proxy activo · Make configurado'
      : 'Proxy activo · Webhook pendiente';

  return (
    <div className="app-shell">
      <aside className="sidebar" aria-label="Navegación principal">
        <div>
          <div className="brand">
            <div className="brand-mark" aria-hidden="true">
              <Layers size={20} />
            </div>
            <div>
              <p className="brand-title">Gestión de Telas</p>
              <p className="brand-subtitle">Make + Google Sheets</p>
            </div>
          </div>

          <nav className="nav-list">
            {NAV_ITEMS.map((item) => {
              const Icon = item.icon;
              const active = activeTab === item.id;
              return (
                <button
                  key={item.id}
                  type="button"
                  className={`nav-item ${active ? 'is-active' : ''}`}
                  aria-current={active ? 'page' : undefined}
                  onClick={() => onSelectTab(item.id)}
                >
                  <Icon size={18} aria-hidden="true" />
                  <span>{item.label}</span>
                </button>
              );
            })}
          </nav>
        </div>

        <div className="sidebar-footer">
          <div className={`status-pill ${statusClass}`} role="status" aria-live="polite">
            <span className="status-dot" aria-hidden="true" />
            <span>{statusLabel}</span>
          </div>

          {health && health.pendingConfiguration.length > 0 && (
            <div>
              <button
                type="button"
                className="pending-toggle"
                aria-expanded={showPending}
                onClick={() => setShowPending((prev) => !prev)}
              >
                <span>Pendientes de configuración ({health.pendingConfiguration.length})</span>
                {showPending ? <ChevronUp size={14} /> : <ChevronDown size={14} />}
              </button>
              {showPending && (
                <ul className="pending-list" style={{ marginTop: 8 }}>
                  {health.pendingConfiguration.map((item) => (
                    <li key={item}>{item}</li>
                  ))}
                </ul>
              )}
            </div>
          )}
        </div>
      </aside>

      <div>
        <header className="mobile-topbar">
          <div className="mobile-header-row">
            <div className="brand" style={{ padding: 0 }}>
              <div className="brand-mark" aria-hidden="true">
                <Layers size={18} />
              </div>
              <div>
                <p className="brand-title" style={{ fontSize: '1.05rem' }}>
                  Gestión de Telas
                </p>
              </div>
            </div>
            <div className={`status-pill ${statusClass}`} role="status">
              <span className="status-dot" aria-hidden="true" />
              <span>{health?.makeConfigured ? 'Make listo' : healthError ? 'Sin proxy' : 'Pendiente'}</span>
            </div>
          </div>

          <nav className="mobile-nav" aria-label="Navegación móvil">
            {NAV_ITEMS.map((item) => {
              const Icon = item.icon;
              const active = activeTab === item.id;
              return (
                <button
                  key={item.id}
                  type="button"
                  className={`nav-item ${active ? 'is-active' : ''}`}
                  aria-current={active ? 'page' : undefined}
                  onClick={() => onSelectTab(item.id)}
                >
                  <Icon size={16} aria-hidden="true" />
                  <span>{item.label}</span>
                </button>
              );
            })}
          </nav>
        </header>

        <main className="main-area">
          <div className="main-container">{children}</div>
        </main>
      </div>
    </div>
  );
}
