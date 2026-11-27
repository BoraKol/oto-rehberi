import { createRoot } from 'react-dom/client';
import App from './App.tsx';
import { ErrorBoundary } from './components/ErrorBoundary.tsx';
import { applyThemeToDocument, loadStoredTheme } from './domain/themes.ts';
import { ThemeProvider } from './hooks/useTheme.tsx';
import './index.css';

// Synchronously apply persisted theme before initial paint (zero FOUC, 100% CSP-safe)
applyThemeToDocument(loadStoredTheme());

createRoot(document.getElementById('root')!).render(
  <ErrorBoundary>
    <ThemeProvider>
      <App />
    </ThemeProvider>
  </ErrorBoundary>,
);
