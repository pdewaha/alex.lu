import React from 'react';
import { createRoot } from 'react-dom/client';
import './styles.css';
import { I18nProvider } from './i18n.jsx';
import App from './App.jsx';
import { initNativeShell } from './native/capacitor.js';
import { initPwaShell } from './pwa/pwa.js';

initNativeShell();
initPwaShell();

// Auto-recover cleanly if a lazy-loaded JS chunk was replaced by a newer deploy
window.addEventListener('vite:preloadError', (event) => {
  event.preventDefault();
  const key = 'alex_lu_chunk_reload_at';
  try {
    const last = Number(sessionStorage.getItem(key) || '0');
    if (Date.now() - last > 10000) {
      sessionStorage.setItem(key, String(Date.now()));
      window.location.reload();
    }
  } catch {
    window.location.reload();
  }
});

class AppErrorBoundary extends React.Component {
  constructor(props) {
    super(props);
    this.state = { error: null };
  }
  static getDerivedStateFromError(error) {
    return { error };
  }
  componentDidCatch(error) {
    console.error('alex.lu render error:', error);
    const msg = String(error?.message || '');
    if (/dynamically imported module|Loading chunk|Importing a module script failed/i.test(msg)) {
      try {
        const last = Number(sessionStorage.getItem('alex_lu_chunk_reload_at') || '0');
        if (Date.now() - last > 10000) {
          sessionStorage.setItem('alex_lu_chunk_reload_at', String(Date.now()));
          window.location.reload();
        }
      } catch {
        // fall through to recovery UI
      }
    }
  }
  render() {
    if (this.state.error) {
      return (
        <div
          style={{
            minHeight: '100vh',
            display: 'flex',
            alignItems: 'center',
            justifyContent: 'center',
            padding: 24,
            background: '#f5f4f0',
            color: '#111114',
            fontFamily: 'Inter, system-ui, sans-serif'
          }}
        >
          <div
            style={{
              maxWidth: 420,
              width: '100%',
              background: '#ffffff',
              border: '1px solid #e4e4e7',
              borderRadius: 12,
              padding: 22,
              textAlign: 'center',
              boxShadow: '0 10px 30px rgba(0,0,0,0.08)'
            }}
          >
            <div style={{ fontWeight: 800, fontSize: 17, marginBottom: 8 }}>alex.lu</div>
            <p style={{ fontSize: 13.5, color: '#52525b', margin: '0 0 16px', lineHeight: 1.45 }}>
              E klenge Feeler ass opgetrueden. Lued d’Säit kuerz nei.
            </p>
            <button
              type="button"
              onClick={() => window.location.reload()}
              style={{
                background: '#e01e24',
                color: '#ffffff',
                border: 'none',
                borderRadius: 8,
                padding: '9px 18px',
                fontWeight: 700,
                fontSize: 13.5,
                cursor: 'pointer'
              }}
            >
              Reload
            </button>
          </div>
        </div>
      );
    }
    return this.props.children;
  }
}

createRoot(document.getElementById('root')).render(
  <React.StrictMode>
    <AppErrorBoundary>
      <I18nProvider>
        <App />
      </I18nProvider>
    </AppErrorBoundary>
  </React.StrictMode>
);
