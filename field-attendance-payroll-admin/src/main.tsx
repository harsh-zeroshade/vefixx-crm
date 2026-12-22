import { StrictMode } from 'react';
import { createRoot } from 'react-dom/client';
import { BrowserRouter, HashRouter } from 'react-router-dom';
import 'leaflet/dist/leaflet.css';
import './index.css';
import App from './App.tsx';
import { AuthProvider } from './contexts/AuthContext.tsx';
import { ToastProvider } from './components/ui.tsx';

// When running inside Electron the page is served from file://, which
// BrowserRouter cannot handle (it needs an HTTP origin). HashRouter works
// correctly in both environments, so we use it whenever the protocol is file:.
const isElectron = typeof window !== 'undefined' && window.location.protocol === 'file:';
const Router = isElectron ? HashRouter : BrowserRouter;

createRoot(document.getElementById('root')!).render(
  <StrictMode>
    <Router>
      <ToastProvider>
        <AuthProvider>
          <App />
        </AuthProvider>
      </ToastProvider>
    </Router>
  </StrictMode>
);
