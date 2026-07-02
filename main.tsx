import {StrictMode} from 'react';
import {createRoot} from 'react-dom/client';
import App from './App.tsx';
import './index.css';

// Safe global overrides to prevent DOMExceptions / "Script error" in restricted iframe environments
try {
  const originalConfirm = window.confirm;
  window.confirm = function (message?: string) {
    try {
      return originalConfirm(message);
    } catch (e) {
      console.warn("window.confirm was blocked by iframe sandbox, falling back to secure denial.", e);
      return false; // Safe default (Cancel) to prevent destructive actions (Issue 10)
    }
  };
} catch (e) {
  window.confirm = () => false; // Secure fallback
}

try {
  const originalAlert = window.alert;
  window.alert = function (message?: any) {
    try {
      originalAlert(message);
    } catch (e) {
      console.warn("window.alert was blocked by iframe sandbox:", message, e);
    }
  };
} catch (e) {
  window.alert = () => {};
}

try {
  const originalPrompt = window.prompt;
  window.prompt = function (message?: string, defaultValue?: string) {
    try {
      return originalPrompt(message, defaultValue);
    } catch (e) {
      console.warn("window.prompt was blocked by iframe sandbox, falling back to default/empty value.", e);
      return defaultValue || "";
    }
  };
} catch (e) {
  window.prompt = (msg, def) => def || "";
}

createRoot(document.getElementById('root')!).render(
  <StrictMode>
    <App />
  </StrictMode>,
);
