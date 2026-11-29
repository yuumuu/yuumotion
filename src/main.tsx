import React from 'react';
import ReactDOM from 'react-dom/client';
import { HelmetProvider } from 'react-helmet-async';
import { App } from './App';
import { PreferencesProvider } from './context/PreferencesContext';
import { ErrorBoundary } from './components/layout/ErrorBoundary';
import './index.css';

// Muat ulang otomatis sekali jika chunk JS lama kadaluwarsa setelah deploy baru
window.addEventListener('vite:preloadError', (event) => {
  event.preventDefault();
  const key = 'yuumotion_chunk_reload';
  if (!sessionStorage.getItem(key)) {
    sessionStorage.setItem(key, '1');
    window.location.reload();
  }
});

ReactDOM.createRoot(document.getElementById('root')!).render(
  <React.StrictMode>
    <HelmetProvider>
      <ErrorBoundary>
        <PreferencesProvider>
          <App />
        </PreferencesProvider>
      </ErrorBoundary>
    </HelmetProvider>
  </React.StrictMode>
);
