const API_BASE_URL = import.meta.env.VITE_NODE_API_URL || 'http://localhost:5000/api';

export function getStoredToken() {
  return localStorage.getItem('pulseai_token');
}

export function setStoredToken(token) {
  if (token) {
    localStorage.setItem('pulseai_token', token);
  } else {
    localStorage.removeItem('pulseai_token');
  }
}

export async function apiRequest(endpoint, options = {}) {
  const token = getStoredToken();
  const headers = {
    'Content-Type': 'application/json',
    ...(options.headers || {})
  };

  if (token) {
    headers.Authorization = `Bearer ${token}`;
  }

  const response = await fetch(`${API_BASE_URL}${endpoint}`, {
    ...options,
    headers
  });

  const contentType = response.headers.get('content-type') || '';
  const data = contentType.includes('application/json') ? await response.json() : null;

  if (!response.ok) {
    const message = data?.message || data?.error || `Request failed (${response.status})`;
    const error = new Error(message);
    error.status = response.status;
    error.data = data;
    throw error;
  }

  return data;
}
