import { StrictMode } from 'react';
import { createRoot } from 'react-dom/client';
import App from './App.jsx';
import Home from './home/Home.jsx';
import { usePath } from './router.js';
import './landing.css';

// The public homepage stays at "/"; authenticated dashboards live at "/app".
function Root() {
  const path = usePath();
  return path === '/app' || path.startsWith('/app/') ? <App /> : <Home />;
}

createRoot(document.getElementById('root')).render(
  <StrictMode>
    <Root />
  </StrictMode>,
);
