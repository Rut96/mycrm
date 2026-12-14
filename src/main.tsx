import { StrictMode } from 'react';
import { createRoot } from 'react-dom/client';
import App from './App';
import { Compare } from './Compare';
import { applyTheme, currentTheme } from './theme';
import './styles.css';

applyTheme(currentTheme());
const compare = new URLSearchParams(location.search).has('compare');

createRoot(document.getElementById('root')!).render(<StrictMode>{compare ? <Compare /> : <App />}</StrictMode>);
