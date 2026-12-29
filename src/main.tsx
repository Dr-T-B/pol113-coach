import { StrictMode } from 'react';
import { createRoot } from 'react-dom/client';
import './styles.css';
import { App } from './App.tsx';
import { store } from './lib/store.ts';
import { startSync } from './lib/sync.ts';
import { startOffline } from './lib/update.ts';

startOffline();
createRoot(document.getElementById('root')!).render(<StrictMode><App /></StrictMode>);
void store.open().then(startSync);
