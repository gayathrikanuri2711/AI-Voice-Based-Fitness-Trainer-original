import { env } from '../config/env.js';
import { AppError } from '../middleware/errorHandler.js';

async function callAiService(path, options = {}) {
  const url = `${env.ai.serviceUrl}${path}`;
  let response;

  try {
    response = await fetch(url, {
      ...options,
      headers: {
        'Content-Type': 'application/json',
        'X-Internal-Secret': env.ai.internalSecret,
        ...(options.headers || {})
      },
      signal: AbortSignal.timeout(5000)
    });
  } catch (err) {
    throw new AppError('AI service is currently unreachable.', 503, err.message);
  }

  const contentType = response.headers.get('content-type') || '';
  const data = contentType.includes('application/json') ? await response.json() : null;

  if (!response.ok) {
    throw new AppError(
      data?.detail || data?.message || `AI service error (${response.status})`,
      response.status
    );
  }

  return data;
}

export async function checkAiHealth() {
  return callAiService('/ai/health', { method: 'GET' });
}

export async function initAiSession(payload) {
  return callAiService('/ai/sessions/init', {
    method: 'POST',
    body: JSON.stringify(payload)
  });
}

export async function finalizeAiSession(sessionId) {
  return callAiService(`/ai/sessions/${encodeURIComponent(sessionId)}/finalize`, {
    method: 'POST'
  });
}
