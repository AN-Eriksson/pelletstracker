import React from 'react';
import { createRoot } from 'react-dom/client';
import App from './App';
import './style.css';
import { watchSystemTheme } from './lib/theme';

watchSystemTheme();

const container = document.getElementById('root');
if (!container) {
  throw new Error('Root element with id="root" not found in index.html');
}
createRoot(container).render(
  <React.StrictMode>
    <App />
  </React.StrictMode>,
);
