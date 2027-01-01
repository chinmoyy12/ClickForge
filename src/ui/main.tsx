import { createRoot } from 'react-dom/client'; import './styles.css'; import { App } from './App'; import { get, set, commit } from './store'; import { player, useRendered } from './player'; import { rendered } from './rendered';
useRendered(rendered);
(window as any).__cf = { get, set, commit, player, rendered }; // used by the automated UI tests
createRoot(document.getElementById('root')!).render(<App />);
