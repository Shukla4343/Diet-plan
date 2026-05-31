// In dev, Vite proxies /api → localhost:3001.
// In production, set VITE_API_URL to the Render backend URL.
const BASE = import.meta.env.VITE_API_URL || '';

export function apiUrl(path) {
  return `${BASE}${path}`;
}
