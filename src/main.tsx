import { StrictMode } from 'react';
import { createRoot } from 'react-dom/client';
import App from './App';
import './styles.css';
import { initUpdates } from './lib/update';
import { initSync } from './lib/sync';

createRoot(document.getElementById('root')!).render(<StrictMode><App /></StrictMode>);

initUpdates();
initSync();
