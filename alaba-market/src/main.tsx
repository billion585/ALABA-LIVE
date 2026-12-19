import './recovery';
import { createRoot } from 'react-dom/client';
import App from './App.tsx';
import { ErrorBoundary } from './components/ErrorBoundary.tsx';
import './index.css';

createRoot(document.getElementById('root')!).render(
  <ErrorBoundary>
    {import.meta.env.MODE === 'vercel' && (
      <aside className="bg-slate-950 px-4 py-2 text-center text-xs text-amber-200">
        GOLDX web · Read-only market view. MT5, demo execution and account history run on the local terminal.
      </aside>
    )}
    <App />
  </ErrorBoundary>
);
