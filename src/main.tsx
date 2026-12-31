import { createRoot } from 'react-dom/client';
import './index.css';

function showBootstrapError(rootEl: HTMLElement | null, error: unknown): void {
  const rawMessage =
    error instanceof Error
      ? error.message
      : typeof error === 'string'
        ? error
        : 'An unexpected startup error prevented the app from loading.';
  console.error('Uganda CBC AI failed to initialize:', error);

  const wrapper = document.createElement('div');
  wrapper.setAttribute('role', 'alert');
  wrapper.style.cssText =
    'min-height:100vh;display:flex;align-items:center;justify-content:center;background:#f8fafc;color:#0f172a;padding:24px;font-family:system-ui,-apple-system,sans-serif;';

  const card = document.createElement('div');
  card.style.cssText =
    'max-width:480px;width:100%;background:#ffffff;border:1px solid #e2e8f0;border-radius:12px;padding:24px;box-shadow:0 1px 3px rgba(0,0,0,0.06);';

  const heading = document.createElement('h1');
  heading.style.cssText = 'margin:0 0 8px;font-size:20px;font-weight:700;color:#0b1d36;';
  heading.textContent = 'Unable to start Uganda CBC AI';

  const body = document.createElement('p');
  body.style.cssText = 'margin:0 0 12px;font-size:14px;line-height:1.5;color:#475569;';
  body.textContent =
    'A startup error occurred before the page could render. Please reload or check the browser console for details.';

  const details = document.createElement('pre');
  details.style.cssText =
    'margin:0 0 16px;padding:10px 12px;border-radius:8px;background:#f1f5f9;color:#0f172a;font-size:12px;white-space:pre-wrap;word-break:break-word;';
  details.textContent = rawMessage.slice(0, 320);

  const button = document.createElement('button');
  button.type = 'button';
  button.style.cssText =
    'border:0;border-radius:8px;padding:10px 16px;background:#0d6a45;color:#ffffff;font-size:14px;font-weight:600;cursor:pointer;';
  button.textContent = 'Reload page';
  button.addEventListener('click', () => window.location.reload());

  card.append(heading, body, details, button);
  wrapper.appendChild(card);

  if (rootEl) {
    rootEl.replaceChildren(wrapper);
  } else {
    document.body.appendChild(wrapper);
  }
}

const rootEl = document.getElementById('root');

if (!rootEl) {
  showBootstrapError(null, 'Missing #root mount element in index.html.');
} else {
  let mounted = false;

  window.addEventListener('error', (event) => {
    if (!mounted && !rootEl.hasChildNodes()) {
      showBootstrapError(rootEl, event.error || event.message);
    }
  });

  import('./App.tsx')
    .then(({ default: App }) => {
      createRoot(rootEl).render(<App />);
      mounted = true;
    })
    .catch((err) => {
      showBootstrapError(rootEl, err);
    });
}
